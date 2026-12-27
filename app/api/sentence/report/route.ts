import { NextResponse, type NextRequest } from "next/server";
import { isValidSessionId, isValidUuid } from "@/lib/game-validation";
import { maybeHideReportedSentence } from "@/lib/sentence-moderation";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: { sentenceId?: string; sessionId?: string; reason?: string };
  try {
    body = (await request.json()) as {
      sentenceId?: string;
      sessionId?: string;
      reason?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isValidUuid(body.sentenceId) || !isValidSessionId(body.sessionId)) {
    return NextResponse.json(
      { error: "Invalid sentenceId or sessionId." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const cleanReason = (body.reason ?? "").trim().slice(0, 300) || null;

  const { error: reportErr } = await supabase.from("reports").upsert(
    {
      sentence_id: body.sentenceId,
      voter_session_id: body.sessionId,
      reason: cleanReason,
    },
    { onConflict: "sentence_id,voter_session_id", ignoreDuplicates: true },
  );

  if (
    reportErr &&
    !/reports|does not exist|PGRST205|42P01/i.test(reportErr.message)
  ) {
    return NextResponse.json({ error: reportErr.message }, { status: 400 });
  }

  const { hidden, error: hideErrMsg } = await maybeHideReportedSentence(
    supabase,
    body.sentenceId,
  );

  if (hideErrMsg) {
    return NextResponse.json({ error: hideErrMsg }, { status: 400 });
  }

  return NextResponse.json({ ok: true, hidden });
}
