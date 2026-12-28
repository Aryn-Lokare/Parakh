import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import {
  normalizeSentenceForDedup,
  validateSentenceInput,
} from "@/lib/game-validation";
import {
  attachPlayerCookie,
  getOrCreatePlayer,
  hashRequestIp,
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import { checkTextSafety } from "@/lib/safety";
import { checkWithSaaras, synthesizeSpeech } from "@/lib/sarvam";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
  VOICE_CLIPS_BUCKET,
} from "@/lib/supabase";
import {
  LANGUAGES,
  VOTES_PER_BONUS_SHOT,
  type LanguageKey,
} from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));
const SUBMIT_WINDOW_MS = 60 * 60 * 1000;
const submitMemoryMap = new Map<string, number[]>();

function checkMemoryRateLimit(key: string, limit: number): boolean {
  const now = Date.now();
  if (submitMemoryMap.size > 2000) {
    for (const [k, times] of submitMemoryMap.entries()) {
      if (times.every((t) => now - t > SUBMIT_WINDOW_MS)) {
        submitMemoryMap.delete(k);
      }
    }
  }
  const recent = (submitMemoryMap.get(key) ?? []).filter(
    (t) => now - t <= SUBMIT_WINDOW_MS,
  );
  if (recent.length >= limit) {
    submitMemoryMap.set(key, recent);
    return false;
  }
  recent.push(now);
  submitMemoryMap.set(key, recent);
  return true;
}

async function checkAndRecordRateLimit(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  playerId: string,
  ipHash: string,
): Promise<{ ok: boolean; reason?: string; error?: string }> {
  const { data: rateData, error: rateErr } = await supabase.rpc(
    "check_and_record_rate_limit",
    {
      p_player_id: playerId,
      p_ip_hash: ipHash,
      p_player_limit: 25,
      p_ip_limit: 60,
    },
  );

  if (!rateErr) {
    return {
      ok: Boolean(rateData?.ok),
      reason: rateData?.reason as string | undefined,
    };
  }

  if (
    !/check_and_record_rate_limit|submission_rate_limits|does not exist|schema cache|PGRST202|PGRST205|42883|42P01/i.test(
      rateErr.message,
    )
  ) {
    return { ok: false, error: rateErr.message };
  }

  if (/submission_rate_limits|42P01|PGRST205/i.test(rateErr.message)) {
    if (!checkMemoryRateLimit(`p:${playerId}`, 25)) {
      return { ok: false, reason: "player_rate_limit" };
    }
    if (!checkMemoryRateLimit(`ip:${ipHash}`, 60)) {
      return { ok: false, reason: "ip_rate_limit" };
    }
    return { ok: true };
  }

  // Fallback when RPC is missing or PostgREST schema cache is stale
  const oneHourAgo = new Date(Date.now() - SUBMIT_WINDOW_MS).toISOString();
  const [playerRes, ipRes] = await Promise.all([
    supabase
      .from("submission_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("player_id", playerId)
      .gte("created_at", oneHourAgo),
    supabase
      .from("submission_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", oneHourAgo),
  ]);

  if (playerRes.error || ipRes.error) {
    if (!checkMemoryRateLimit(`p:${playerId}`, 25)) {
      return { ok: false, reason: "player_rate_limit" };
    }
    if (!checkMemoryRateLimit(`ip:${ipHash}`, 60)) {
      return { ok: false, reason: "ip_rate_limit" };
    }
    return { ok: true };
  }

  if ((playerRes.count ?? 0) >= 25) {
    return { ok: false, reason: "player_rate_limit" };
  }
  if ((ipRes.count ?? 0) >= 60) {
    return { ok: false, reason: "ip_rate_limit" };
  }

  await supabase.from("submission_rate_limits").insert({
    player_id: playerId,
    ip_hash: ipHash,
  });
  return { ok: true };
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: { text?: string; language?: string; isDailyChallenge?: boolean };
  try {
    body = (await request.json()) as {
      text?: string;
      language?: string;
      isDailyChallenge?: boolean;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawLanguage = (body.language ?? "auto").trim();
  const isAuto = rawLanguage === "auto";
  const requestedLanguage = isAuto ? null : (rawLanguage as LanguageKey);
  if (
    !isAuto &&
    (!requestedLanguage || !VALID_LANGUAGES.has(requestedLanguage))
  ) {
    return NextResponse.json(
      { error: "Choose Auto-detect or one of the four supported languages." },
      { status: 400 },
    );
  }

  const validated = validateSentenceInput(body.text ?? "");
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const text = validated.text;
  const normalizedText = normalizeSentenceForDedup(text);
  const supabase = getSupabaseAdmin();

  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  let playerState: Awaited<ReturnType<typeof getOrCreatePlayer>>;
  try {
    playerState = await getOrCreatePlayer(token);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const { player, isNewCookie } = playerState;

  // Check duplicate (ignore case, whitespace, punctuation) without spending a shot
  let dupQuery = supabase
    .from("sentences")
    .select(
      "id, player_id, text, language, status, is_approved_for_voting, clips(id, audio_path, saaras_transcript, saaras_flagged)",
    )
    .eq("normalized_text", normalizedText)
    .eq("source", "visitor")
    .in("status", ["public", "review"])
    .limit(5);

  if (requestedLanguage) {
    dupQuery = dupQuery.eq("language", requestedLanguage);
  }

  const { data: existingDups } = await dupQuery;

  const visibleDup = (existingDups ?? []).find(
    (row) => row.status === "public" || row.player_id === player.id,
  );
  if (visibleDup) {
    const clip = Array.isArray(visibleDup.clips) ? visibleDup.clips[0] : null;
    if (clip) {
      const dupRes = NextResponse.json({
        ok: true,
        duplicate: true,
        sentenceId: visibleDup.id,
        clipId: clip.id,
        isApprovedForVoting: Boolean(visibleDup.is_approved_for_voting),
        text: visibleDup.text,
        language: visibleDup.language,
        status: visibleDup.status,
        audioUrl: getClipPublicUrl(clip.audio_path),
        saarasTranscript: clip.saaras_transcript ?? null,
        saarasFlagged: clip.saaras_flagged ?? false,
        shotsLeft: player.shots,
      });
      if (isNewCookie) attachPlayerCookie(dupRes, player.cookie_token);
      return dupRes;
    }
  }

  // Pre-check player shots and daily cap before calling LLM/TTS
  if (player.shots <= 0) {
    const errRes = NextResponse.json(
      {
        error: `You are out of shots. Vote on ${VOTES_PER_BONUS_SHOT} sentences to earn 1 more shot.`,
        code: "no_shots_left",
        shotsLeft: 0,
      },
      { status: 429 },
    );
    if (isNewCookie) attachPlayerCookie(errRes, player.cookie_token);
    return errRes;
  }

  const dailyCap = Math.max(1, Number(process.env.DAILY_GENERATION_CAP) || 500);
  const today = new Date().toISOString().slice(0, 10);
  const { data: dailyRow } = await supabase
    .from("daily_usage")
    .select("generations_count")
    .eq("usage_date", today)
    .maybeSingle();

  if ((dailyRow?.generations_count ?? 0) >= dailyCap) {
    const errRes = NextResponse.json(
      {
        error:
          "New shots tomorrow. Today’s generation limit has been reached, and voting stays open.",
        code: "daily_cap_reached",
        shotsLeft: player.shots,
      },
      { status: 429 },
    );
    if (isNewCookie) attachPlayerCookie(errRes, player.cookie_token);
    return errRes;
  }

  // Rate limit: 25/hour per player (shots already gate volume), 60/hour per hashed IP
  const ipHash = hashRequestIp(request);
  const rateResult = await checkAndRecordRateLimit(supabase, player.id, ipHash);

  if (rateResult.error) {
    return NextResponse.json({ error: rateResult.error }, { status: 500 });
  }

  if (!rateResult.ok) {
    const reason = rateResult.reason;
    const message =
      reason === "player_rate_limit"
        ? "Hourly limit reached (25 sentences per hour). Keep voting while you wait, and try again soon."
        : "Too many submissions from this network right now. Please try again in a little while.";
    const rateRes = NextResponse.json(
      { error: message, code: reason, shotsLeft: player.shots },
      { status: 429 },
    );
    if (isNewCookie) attachPlayerCookie(rateRes, player.cookie_token);
    return rateRes;
  }

  // Safety check + language classification with sarvam-105b before spending a shot or calling TTS
  const safety = await checkTextSafety(text);
  if (safety.verdict === "unsafe") {
    const unsafeRes = NextResponse.json(
      {
        error:
          "That sentence cannot be generated because it contains unsafe language or personal details. No shot was spent.",
        code: "unsafe_content",
        shotsLeft: player.shots,
      },
      { status: 400 },
    );
    if (isNewCookie) attachPlayerCookie(unsafeRes, player.cookie_token);
    return unsafeRes;
  }

  const resolvedLanguage: LanguageKey =
    requestedLanguage ?? safety.detectedLanguage;

  // Reserve 1 shot + daily cap atomically before calling TTS
  const { data: reserveData, error: reserveErr } = await supabase.rpc(
    "reserve_shot_and_cap",
    {
      p_player_id: player.id,
      p_daily_cap: dailyCap,
    },
  );

  if (reserveErr) {
    return NextResponse.json({ error: reserveErr.message }, { status: 500 });
  }

  if (!reserveData?.ok) {
    const reason = reserveData?.reason;
    const message =
      reason === "daily_cap_reached"
        ? "New shots tomorrow. Today’s generation limit has been reached, and voting stays open."
        : `You are out of shots. Vote on ${VOTES_PER_BONUS_SHOT} sentences to earn 1 more shot.`;
    const errRes = NextResponse.json(
      { error: message, code: reason, shotsLeft: player.shots },
      { status: 429 },
    );
    if (isNewCookie) attachPlayerCookie(errRes, player.cookie_token);
    return errRes;
  }

  const shotsLeft = Number(
    reserveData.shots_left ?? Math.max(0, player.shots - 1),
  );
  const sentenceStatus = safety.verdict === "safe" ? "public" : "review";
  const safetyStatus = safety.verdict === "safe" ? "safe" : "unsure";
  // Wait for the creator to listen and cast their initial vote on /play before listing on /vote
  const approvedForVoting = false;
  let createdSentenceId: string | null = null;

  try {
    const { audioBuffer, speaker } = await synthesizeSpeech({
      text,
      language: resolvedLanguage,
      variant: "v4_pro",
    });

    const { data: sentenceRow, error: sentErr } = await supabase
      .from("sentences")
      .insert({
        text,
        normalized_text: normalizedText,
        language: resolvedLanguage,
        category: "visitor",
        source: "visitor",
        player_id: player.id,
        author_nickname: player.nickname,
        safety_status: safetyStatus,
        status: sentenceStatus,
        is_approved_for_voting: approvedForVoting,
        is_daily_challenge: Boolean(body.isDailyChallenge),
      })
      .select("id")
      .single();

    if (sentErr || !sentenceRow) {
      throw new Error(
        `Failed saving sentence: ${sentErr?.message ?? "unknown error"}`,
      );
    }

    createdSentenceId = sentenceRow.id as string;
    const clipId = randomUUID();
    const audioPath = `${createdSentenceId}/${clipId}.wav`;

    const { error: uploadErr } = await supabase.storage
      .from(VOICE_CLIPS_BUCKET)
      .upload(audioPath, audioBuffer, {
        contentType: "audio/wav",
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Audio upload failed: ${uploadErr.message}`);
    }

    let saarasTranscript: string | null = null;
    let saarasFlagged = false;
    try {
      const stt = await checkWithSaaras({
        audioBuffer,
        language: resolvedLanguage,
        originalText: text,
      });
      saarasTranscript = stt.transcript;
      saarasFlagged = stt.flagged;
    } catch {
      // Non-fatal: clip still plays if Saaras STT check times out
    }

    const { error: clipErr } = await supabase.from("clips").insert({
      id: clipId,
      sentence_id: createdSentenceId,
      model: "v4_pro",
      speaker,
      audio_path: audioPath,
      saaras_transcript: saarasTranscript,
      saaras_flagged: saarasFlagged,
    });

    if (clipErr) {
      throw new Error(`Failed saving clip: ${clipErr.message}`);
    }

    const res = NextResponse.json({
      ok: true,
      duplicate: false,
      sentenceId: createdSentenceId,
      clipId,
      isApprovedForVoting: false,
      text,
      language: resolvedLanguage,
      autoDetected: isAuto,
      status: sentenceStatus,
      safetyStatus,
      audioUrl: getClipPublicUrl(audioPath),
      saarasTranscript,
      saarasFlagged,
      shotsLeft,
    });
    if (isNewCookie) attachPlayerCookie(res, player.cookie_token);
    return res;
  } catch (err) {
    if (createdSentenceId) {
      await supabase.from("sentences").delete().eq("id", createdSentenceId);
    }
    await supabase.rpc("refund_shot_and_cap", { p_player_id: player.id });

    const message =
      err instanceof Error
        ? err.message
        : "Voice generation failed. Shot refunded.";
    const failRes = NextResponse.json(
      { error: message, shotsLeft: player.shots },
      { status: 500 },
    );
    if (isNewCookie) attachPlayerCookie(failRes, player.cookie_token);
    return failRes;
  }
}
