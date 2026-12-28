import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { getTodayDailyChallenge } from "@/lib/daily-challenge";
import {
  attachOnboardedCookie,
  attachPlayerCookie,
  getOrCreatePlayer,
  isDefaultNickname,
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { VOTES_PER_BONUS_SHOT } from "@/lib/types";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, migrationNeeded: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
    const { player, isNewCookie } = await getOrCreatePlayer(token);

    const supabase = getSupabaseAdmin();
    const dailyCap = Math.max(1, Number(process.env.DAILY_GENERATION_CAP) || 500);
    const today = new Date().toISOString().slice(0, 10);

    const [{ data: dailyRow }, { data: recentRows }, { count: totalPlayerVotes }] =
      await Promise.all([
        supabase
          .from("daily_usage")
          .select("generations_count")
          .eq("usage_date", today)
          .maybeSingle(),
        supabase
          .from("sentences")
          .select(
            "id, text, language, status, is_approved_for_voting, trip_rewarded, is_daily_challenge, created_at, clips(id, audio_path, saaras_transcript, saaras_flagged)",
          )
          .eq("player_id", player.id)
          .eq("source", "visitor")
          .order("created_at", { ascending: false })
          .limit(24),
        supabase
          .from("votes")
          .select("*", { count: "exact", head: true })
          .eq("player_id", player.id),
      ]);

    const recentIds = (recentRows ?? []).map((r) => r.id as string);
    const { data: voteRows } =
      recentIds.length > 0
        ? await supabase
            .from("votes")
            .select("sentence_id, player_id, verdict")
            .in("sentence_id", recentIds)
            .in("verdict", ["correct", "wrong"])
        : { data: [] };

    const voteStats = new Map<string, { total: number; wrong: number }>();
    const creatorVotes = new Map<string, string>();
    for (const v of voteRows ?? []) {
      const sid = v.sentence_id as string;
      if (v.player_id && v.player_id === player.id) {
        if (v.verdict === "correct" || v.verdict === "wrong") {
          creatorVotes.set(sid, v.verdict);
        }
        continue;
      }
      const entry = voteStats.get(sid) ?? { total: 0, wrong: 0 };
      entry.total += 1;
      if (v.verdict === "wrong") entry.wrong += 1;
      voteStats.set(sid, entry);
    }

    const usedToday = dailyRow?.generations_count ?? 0;
    const dailyCapReached = usedToday >= dailyCap;
    const voteCount = totalPlayerVotes ?? 0;
    const dailyChallengeCompletedToday = (recentRows ?? []).some(
      (r) =>
        Boolean(r.is_daily_challenge) &&
        typeof r.created_at === "string" &&
        r.created_at.slice(0, 10) === today,
    );

    const recentSubmissions = (recentRows ?? []).map((row) => {
      const clip = Array.isArray(row.clips) ? row.clips[0] : null;
      const stats = voteStats.get(row.id as string) ?? { total: 0, wrong: 0 };
      let outcome = "Pending";
      if (row.status === "review") {
        outcome = "Waiting for review (private)";
      } else if (row.status === "hidden") {
        outcome = "Hidden after reports";
      } else if (row.status === "rejected") {
        outcome = "Rejected";
      } else if (!row.is_approved_for_voting) {
        outcome = "Needs your vote";
      } else if (stats.total >= 3 && stats.wrong > stats.total / 2) {
        outcome = "Confirmed trip (+3 shots)";
      } else if (stats.total >= 3) {
        outcome = "Held up (voice got it right)";
      } else {
        outcome = `Pending (${stats.total}/3 votes)`;
      }

      return {
        sentenceId: row.id,
        clipId: clip?.id ?? null,
        isApprovedForVoting: Boolean(row.is_approved_for_voting),
        text: row.text,
        language: row.language,
        status: row.status,
        isDailyChallenge: Boolean(row.is_daily_challenge),
        outcome,
        crowdTotal: stats.total,
        crowdWrong: stats.wrong,
        creatorVerdict: creatorVotes.get(row.id as string) ?? null,
        audioUrl: clip ? getClipPublicUrl(clip.audio_path) : null,
        saarasTranscript: clip?.saaras_transcript ?? null,
        saarasFlagged: clip?.saaras_flagged ?? false,
      };
    });

    const res = NextResponse.json(
      {
        configured: true,
        migrationNeeded: false,
        player: {
          id: player.id,
          nickname: player.nickname,
          shots: player.shots,
          languages: player.languages,
          onboardingDone: player.onboarding_done,
          onboarded: player.onboarding_done,
          needsNickname: isDefaultNickname(player.nickname),
          totalVotes: voteCount,
          votesTowardNextShot: voteCount % VOTES_PER_BONUS_SHOT,
        },
        dailyCapReached,
        dailyRemaining: Math.max(0, dailyCap - usedToday),
        dailyChallenge: getTodayDailyChallenge(),
        dailyChallengeCompletedToday,
        recentSubmissions,
      },
      { headers: { "Cache-Control": "no-store" } },
    );

    if (isNewCookie) {
      attachPlayerCookie(res, player.cookie_token);
    }
    if (player.onboarding_done) {
      attachOnboardedCookie(res);
    }
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const migrationNeeded =
      /players|daily_usage|normalized_text|submission_rate_limits|PGRST205|42P01/i.test(
        msg,
      );
    return NextResponse.json(
      {
        configured: true,
        migrationNeeded,
        error: migrationNeeded
          ? "Run supabase/trip_the_voice_migration.sql in Supabase SQL Editor first."
          : msg,
      },
      { status: migrationNeeded ? 503 : 500 },
    );
  }
}
