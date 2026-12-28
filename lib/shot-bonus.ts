import type { SupabaseClient } from "@supabase/supabase-js";
import { VOTES_PER_BONUS_SHOT } from "./types";

export interface VoteBonusResult {
  awardedShots: number;
  shotsLeft?: number;
  totalVotes?: number;
}

/**
 * Awards +1 shot for every VOTES_PER_BONUS_SHOT counted votes using optimistic
 * compare-and-set on last_bonus_vote_milestone so concurrent votes never double-credit.
 */
export async function awardVoteBonusShot(
  supabase: SupabaseClient,
  playerId: string,
): Promise<VoteBonusResult> {
  const [{ count: voteCount, error: countErr }, { data: playerRow, error: playerErr }] =
    await Promise.all([
      supabase
        .from("votes")
        .select("id", { count: "exact", head: true })
        .eq("player_id", playerId),
      supabase
        .from("players")
        .select("shots, last_bonus_vote_milestone")
        .eq("id", playerId)
        .maybeSingle(),
    ]);

  if (countErr || playerErr || !playerRow) {
    return { awardedShots: 0 };
  }

  const totalVotes = voteCount ?? 0;
  const milestone = Math.floor(totalVotes / VOTES_PER_BONUS_SHOT);
  const currentShots = Number(playerRow.shots ?? 0);
  const prevMilestone = Number(playerRow.last_bonus_vote_milestone ?? 0);

  if (milestone <= prevMilestone) {
    return {
      awardedShots: 0,
      shotsLeft: currentShots,
      totalVotes,
    };
  }

  const delta = milestone - prevMilestone;
  const { data: updated, error: updateErr } = await supabase
    .from("players")
    .update({
      shots: currentShots + delta,
      last_bonus_vote_milestone: milestone,
    })
    .eq("id", playerId)
    .eq("last_bonus_vote_milestone", prevMilestone)
    .select("shots")
    .maybeSingle();

  if (updateErr || !updated) {
    const { data: latest } = await supabase
      .from("players")
      .select("shots")
      .eq("id", playerId)
      .maybeSingle();
    return {
      awardedShots: 0,
      shotsLeft: typeof latest?.shots === "number" ? latest.shots : currentShots,
      totalVotes,
    };
  }

  return {
    awardedShots: delta,
    shotsLeft: Number(updated.shots ?? currentShots + delta),
    totalVotes,
  };
}
