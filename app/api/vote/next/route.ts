import { connection, NextResponse, type NextRequest } from "next/server";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { LANGUAGES, type BlindBallot, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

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
  const { data, error } = await supabase.rpc("get_next_ballot", {
    p_language: language,
    p_session_id: sessionId,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return NextResponse.json(
      { configured: true, ballot: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const ballot: BlindBallot = {
    sentenceId: row.sentence_id,
    text: row.sentence_text,
    language: row.language,
    clipA: {
      id: row.clip_a_id,
      url: getClipPublicUrl(row.clip_a_path),
    },
    clipB: {
      id: row.clip_b_id,
      url: getClipPublicUrl(row.clip_b_path),
    },
    remainingCount: row.remaining_count ?? 1,
  };

  return NextResponse.json(
    { configured: true, ballot },
    { headers: { "Cache-Control": "no-store" } },
  );
}
