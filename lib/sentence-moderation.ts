import type { SupabaseClient } from "@supabase/supabase-js";

const MISSING_RPC_RE =
  /maybe_hide_reported_sentence|schema cache|PGRST202|42883/i;

export async function maybeHideReportedSentence(
  supabase: SupabaseClient,
  sentenceId: string,
): Promise<{ hidden: boolean; error?: string }> {
  const { data: hidden, error: hideErr } = await supabase.rpc(
    "maybe_hide_reported_sentence",
    { p_sentence_id: sentenceId },
  );

  if (!hideErr) {
    return { hidden: Boolean(hidden) };
  }

  if (!MISSING_RPC_RE.test(hideErr.message)) {
    return { hidden: false, error: hideErr.message };
  }

  // Fallback when RPC is missing or PostgREST schema cache is stale
  const [reportsRes, unfairVotesRes] = await Promise.all([
    supabase
      .from("reports")
      .select("voter_session_id")
      .eq("sentence_id", sentenceId),
    supabase
      .from("votes")
      .select("voter_session_id")
      .eq("sentence_id", sentenceId)
      .eq("wrong_reason", "unfair"),
  ]);

  const distinctSessions = new Set<string>();
  for (const r of reportsRes.data ?? []) {
    if (typeof r.voter_session_id === "string" && r.voter_session_id) {
      distinctSessions.add(r.voter_session_id);
    }
  }
  for (const v of unfairVotesRes.data ?? []) {
    if (typeof v.voter_session_id === "string" && v.voter_session_id) {
      distinctSessions.add(v.voter_session_id);
    }
  }

  if (distinctSessions.size < 2) {
    return { hidden: false };
  }

  const { error: updateErr } = await supabase
    .from("sentences")
    .update({ status: "hidden", is_approved_for_voting: false })
    .eq("id", sentenceId)
    .eq("source", "visitor")
    .eq("status", "public");

  if (updateErr) {
    return { hidden: false, error: updateErr.message };
  }

  return { hidden: true };
}
