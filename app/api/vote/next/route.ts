import { connection, NextResponse, type NextRequest } from "next/server";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { LANGUAGES, type BlindBallot, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

interface DbClipRow {
  id: string;
  model: string;
  audio_path: string;
  saaras_flagged: boolean;
  saaras_transcript: string | null;
}

interface DbSentenceRow {
  id: string;
  text: string;
  language: LanguageKey;
  clips: DbClipRow[];
}

export async function GET(request: NextRequest) {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.",
        configured: false,
        ballot: null,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const language = request.nextUrl.searchParams.get("language") as LanguageKey | null;
  const sessionId = request.nextUrl.searchParams.get("sessionId")?.trim();

  if (!language || !VALID_LANGUAGES.has(language)) {
    return NextResponse.json(
      { error: "Invalid or missing language parameter." },
      { status: 400 },
    );
  }

  if (!sessionId || sessionId.length < 8) {
    return NextResponse.json(
      { error: "Invalid or missing sessionId parameter." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();

  const { count: totalRowsCount } = await supabase
    .from("sentences")
    .select("*", { count: "exact", head: true })
    .eq("is_approved_for_voting", true)
    .eq("safety_status", "safe");
  const totalRows = totalRowsCount ?? 0;

  // Try updated RPC first
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "get_next_ballot",
    {
      p_language: language,
      p_session_id: sessionId,
    },
  );

  const rpcRow = Array.isArray(rpcData) ? rpcData[0] : null;
  if (
    !rpcError &&
    rpcRow &&
    typeof rpcRow.clip_a_saaras_flagged === "boolean"
  ) {
    const ballot: BlindBallot = {
      sentenceId: rpcRow.sentence_id,
      text: rpcRow.sentence_text,
      language: rpcRow.language,
      clipA: {
        id: rpcRow.clip_a_id,
        url: getClipPublicUrl(rpcRow.clip_a_path),
        saarasFlagged: rpcRow.clip_a_saaras_flagged,
        saarasTranscript: rpcRow.clip_a_saaras_transcript ?? null,
      },
      clipB: {
        id: rpcRow.clip_b_id,
        url: getClipPublicUrl(rpcRow.clip_b_path),
        saarasFlagged: rpcRow.clip_b_saaras_flagged,
        saarasTranscript: rpcRow.clip_b_saaras_transcript ?? null,
      },
      remainingCount: rpcRow.remaining_count ?? 1,
      totalRows,
    };

    return NextResponse.json(
      { configured: true, ballot, totalRows },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Fallback query path (also handles un-migrated RPCs cleanly)
  const [{ data: sentenceRows, error: sentErr }, { data: votedRows }] =
    await Promise.all([
      supabase
        .from("sentences")
        .select(
          "id, text, language, clips(id, model, audio_path, saaras_flagged, saaras_transcript)",
        )
        .eq("language", language)
        .eq("safety_status", "safe")
        .eq("is_approved_for_voting", true),
      supabase
        .from("votes")
        .select("sentence_id")
        .eq("voter_session_id", sessionId),
    ]);

  if (sentErr) {
    return NextResponse.json(
      { error: sentErr.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const votedIds = new Set(
    (votedRows ?? []).map((v) => v.sentence_id as string),
  );

  const candidates = ((sentenceRows ?? []) as DbSentenceRow[]).filter((s) => {
    if (votedIds.has(s.id)) return false;
    const hasPro = s.clips?.some((c) => c.model === "v4_pro");
    const hasFlash = s.clips?.some((c) => c.model === "v4_flash");
    return Boolean(hasPro && hasFlash);
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      { configured: true, ballot: null, totalRows },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const flaggedCandidates = candidates.filter((s) =>
    s.clips.some((c) => c.saaras_flagged),
  );
  const pool =
    flaggedCandidates.length > 0 && Math.random() < 0.8
      ? flaggedCandidates
      : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const proClip = chosen.clips.find((c) => c.model === "v4_pro")!;
  const flashClip = chosen.clips.find((c) => c.model === "v4_flash")!;
  const flip = Math.random() < 0.5;
  const first = flip ? proClip : flashClip;
  const second = flip ? flashClip : proClip;

  const ballot: BlindBallot = {
    sentenceId: chosen.id,
    text: chosen.text,
    language: chosen.language,
    clipA: {
      id: first.id,
      url: getClipPublicUrl(first.audio_path),
      saarasFlagged: first.saaras_flagged,
      saarasTranscript: first.saaras_transcript,
    },
    clipB: {
      id: second.id,
      url: getClipPublicUrl(second.audio_path),
      saarasFlagged: second.saaras_flagged,
      saarasTranscript: second.saaras_transcript,
    },
    remainingCount: candidates.length,
    totalRows,
  };

  return NextResponse.json(
    { configured: true, ballot, totalRows },
    { headers: { "Cache-Control": "no-store" } },
  );
}
