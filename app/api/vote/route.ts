import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { VotePayload, VotePreference } from "@/lib/types";

const VALID_PREFERENCES = new Set<VotePreference>([
  "a_better",
  "b_better",
  "no_difference",
]);

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: Partial<VotePayload>;
  try {
    body = (await request.json()) as Partial<VotePayload>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.playedBoth) {
    return NextResponse.json(
      { error: "Please listen to both Clip A and Clip B before voting." },
      { status: 400 },
    );
  }

  if (
    !body.sentenceId ||
    !body.clipAId ||
    !body.clipBId ||
    !body.sessionId ||
    !body.preference ||
    !VALID_PREFERENCES.has(body.preference)
  ) {
    return NextResponse.json(
      { error: "Missing or invalid vote fields." },
      { status: 400 },
    );
  }

  const aWrongTone = Boolean(body.aWrongTone);
  const bWrongTone = Boolean(body.bWrongTone);
  const cleanReason = (body.reason ?? "").trim();

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc("submit_vote", {
    p_sentence_id: body.sentenceId,
    p_clip_a_id: body.clipAId,
    p_clip_b_id: body.clipBId,
    p_preference: body.preference,
    p_a_wrong: Boolean(body.aWrong),
    p_b_wrong: Boolean(body.bWrong),
    p_reason: cleanReason.slice(0, 500),
    p_session_id: body.sessionId,
    p_a_wrong_tone: aWrongTone,
    p_b_wrong_tone: bWrongTone,
  });

  if (error) {
    // Graceful fallback if the 10-arg RPC hasn't been re-applied in Supabase yet
    if (/function .*submit_vote|PGRST202|42883/i.test(error.message)) {
      const toneTags: string[] = [];
      if (aWrongTone) toneTags.push("Clip A wrong tone");
      if (bWrongTone) toneTags.push("Clip B wrong tone");
      const fallbackReason =
        toneTags.length > 0
          ? `[${toneTags.join(", ")}] ${cleanReason}`.trim()
          : cleanReason;

      const { error: fallbackErr } = await supabase.rpc("submit_vote", {
        p_sentence_id: body.sentenceId,
        p_clip_a_id: body.clipAId,
        p_clip_b_id: body.clipBId,
        p_preference: body.preference,
        p_a_wrong: Boolean(body.aWrong) || aWrongTone,
        p_b_wrong: Boolean(body.bWrong) || bWrongTone,
        p_reason: fallbackReason.slice(0, 500),
        p_session_id: body.sessionId,
      });

      if (fallbackErr) {
        return NextResponse.json(
          { error: fallbackErr.message },
          { status: 400 },
        );
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
