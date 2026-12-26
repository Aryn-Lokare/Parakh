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
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import { checkWithSaaras, synthesizeSpeech } from "@/lib/sarvam";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
  VOICE_CLIPS_BUCKET,
} from "@/lib/supabase";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: { text?: string; language?: string };
  try {
    body = (await request.json()) as { text?: string; language?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const language = body.language as LanguageKey | undefined;
  if (!language || !VALID_LANGUAGES.has(language)) {
    return NextResponse.json(
      { error: "Choose one of the four supported languages." },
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

  // Check for existing visitor duplicate (same language + normalized text)
  const { data: existingDup } = await supabase
    .from("sentences")
    .select(
      "id, text, language, status, clips(id, audio_path, saaras_transcript, saaras_flagged)",
    )
    .eq("language", language)
    .eq("normalized_text", normalizedText)
    .eq("source", "visitor")
    .neq("status", "rejected")
    .limit(1)
    .maybeSingle();

  if (existingDup) {
    const clip = Array.isArray(existingDup.clips) ? existingDup.clips[0] : null;
    if (clip) {
      const dupRes = NextResponse.json({
        ok: true,
        duplicate: true,
        sentenceId: existingDup.id,
        text: existingDup.text,
        language: existingDup.language,
        status: existingDup.status,
        audioUrl: getClipPublicUrl(clip.audio_path),
        saarasTranscript: clip.saaras_transcript ?? null,
        saarasFlagged: clip.saaras_flagged ?? false,
        shotsLeft: player.shots,
      });
      if (isNewCookie) attachPlayerCookie(dupRes, player.cookie_token);
      return dupRes;
    }
  }

  // Reserve 1 shot + daily cap atomically before calling TTS
  const dailyCap = Math.max(1, Number(process.env.DAILY_GENERATION_CAP) || 500);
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
        : "You are out of shots. Vote on 5 sentences to earn 1 more shot.";
    const errRes = NextResponse.json(
      { error: message, code: reason, shotsLeft: player.shots },
      { status: 429 },
    );
    if (isNewCookie) attachPlayerCookie(errRes, player.cookie_token);
    return errRes;
  }

  const shotsLeft = Number(reserveData.shots_left ?? Math.max(0, player.shots - 1));
  let createdSentenceId: string | null = null;

  try {
    // Uses SARVAM_TTS_MODEL_PRO and SARVAM_TTS_SPEAKER_PRO from .env.local
    const { audioBuffer, speaker } = await synthesizeSpeech({
      text,
      language,
      variant: "v4_pro",
    });

    const { data: sentenceRow, error: sentErr } = await supabase
      .from("sentences")
      .insert({
        text,
        normalized_text: normalizedText,
        language,
        category: "visitor",
        source: "visitor",
        player_id: player.id,
        author_nickname: player.nickname,
        safety_status: "safe",
        status: "public",
        is_approved_for_voting: true,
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
        language,
        originalText: text,
      });
      saarasTranscript = stt.transcript;
      saarasFlagged = stt.flagged;
    } catch {
      // Non-fatal in Phase 1: clip still plays even if Saaras check times out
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
      text,
      language,
      status: "public",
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
      err instanceof Error ? err.message : "Voice generation failed. Shot refunded.";
    const failRes = NextResponse.json(
      { error: message, shotsLeft: player.shots },
      { status: 500 },
    );
    if (isNewCookie) attachPlayerCookie(failRes, player.cookie_token);
    return failRes;
  }
}
