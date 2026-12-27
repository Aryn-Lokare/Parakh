import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { PLAYER_COOKIE_NAME } from "@/lib/player";
import { getPlayerRankTitle } from "@/lib/ranks";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { LeaderboardEntry } from "@/lib/types";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, migrationNeeded: false, entries: [], currentPlayer: null },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value?.trim();

    let currentPlayerRow: { id: string; nickname: string } | null = null;
    if (token && token.length >= 16) {
      const { data } = await supabase
        .from("players")
        .select("id, nickname")
        .eq("cookie_token", token)
        .maybeSingle();
      if (data) {
        currentPlayerRow = {
          id: data.id as string,
          nickname: (data.nickname as string) || "Player",
        };
      }
    }

    const [
      { data: playerRows, error: playerErr },
      { data: sentenceRows, error: sentErr },
      { data: playerVoteRows },
    ] = await Promise.all([
      supabase.from("players").select("id, nickname").limit(500),
      supabase
        .from("sentences")
        .select("id, player_id, status")
        .eq("source", "visitor")
        .in("status", ["public", "review"])
        .not("player_id", "is", null)
        .limit(3000),
      supabase
        .from("votes")
        .select("player_id")
        .not("player_id", "is", null)
        .limit(5000),
    ]);

    if (playerErr) throw new Error(playerErr.message);
    if (sentErr) throw new Error(sentErr.message);

    const votesCastByPlayer = new Map<string, number>();
    for (const pv of playerVoteRows ?? []) {
      const pid = pv.player_id as string | null;
      if (pid) {
        votesCastByPlayer.set(pid, (votesCastByPlayer.get(pid) ?? 0) + 1);
      }
    }

    const sentenceIds = (sentenceRows ?? []).map((s) => s.id as string);
    const { data: voteRows, error: voteErr } =
      sentenceIds.length > 0
        ? await supabase
            .from("votes")
            .select("sentence_id, player_id, verdict")
            .in("sentence_id", sentenceIds)
            .in("verdict", ["correct", "wrong"])
        : { data: [], error: null };

    if (voteErr) throw new Error(voteErr.message);

    const sentenceOwner = new Map<string, string>();
    for (const s of sentenceRows ?? []) {
      if (s.player_id) {
        sentenceOwner.set(s.id as string, s.player_id as string);
      }
    }

    const sentenceStats = new Map<string, { otherTotal: number; otherWrong: number }>();
    for (const v of voteRows ?? []) {
      const sid = v.sentence_id as string;
      const ownerId = sentenceOwner.get(sid);
      if (ownerId && v.player_id && v.player_id === ownerId) {
        continue;
      }
      const stat = sentenceStats.get(sid) ?? { otherTotal: 0, otherWrong: 0 };
      stat.otherTotal += 1;
      if (v.verdict === "wrong") stat.otherWrong += 1;
      sentenceStats.set(sid, stat);
    }

    const byPlayer = new Map<
      string,
      { confirmedTrips: number; pendingCount: number; submissionsCount: number }
    >();

    for (const s of sentenceRows ?? []) {
      const pid = s.player_id as string | null;
      if (!pid) continue;
      const entry = byPlayer.get(pid) ?? {
        confirmedTrips: 0,
        pendingCount: 0,
        submissionsCount: 0,
      };
      entry.submissionsCount += 1;

      const stats = sentenceStats.get(s.id as string) ?? {
        otherTotal: 0,
        otherWrong: 0,
      };
      if (
        s.status === "public" &&
        stats.otherTotal >= 3 &&
        stats.otherWrong > stats.otherTotal / 2
      ) {
        entry.confirmedTrips += 1;
      } else if (s.status === "review" || stats.otherTotal < 3) {
        entry.pendingCount += 1;
      }

      byPlayer.set(pid, entry);
    }

    const playerNames = new Map<string, string>();
    for (const p of playerRows ?? []) {
      playerNames.set(p.id as string, (p.nickname as string) || "Player");
    }

    const allPlayerIds = new Set<string>([
      ...byPlayer.keys(),
      ...votesCastByPlayer.keys(),
    ]);

    const allEntries: LeaderboardEntry[] = [];
    for (const playerId of allPlayerIds) {
      const stats = byPlayer.get(playerId) ?? {
        confirmedTrips: 0,
        pendingCount: 0,
        submissionsCount: 0,
      };
      const votesCast = votesCastByPlayer.get(playerId) ?? 0;
      allEntries.push({
        playerId,
        nickname: playerNames.get(playerId) ?? "Player",
        confirmedTrips: stats.confirmedTrips,
        pendingCount: stats.pendingCount,
        submissionsCount: stats.submissionsCount,
        votesCast,
        rankTitle: getPlayerRankTitle(stats.confirmedTrips, votesCast),
        isCurrentPlayer: currentPlayerRow?.id === playerId,
      });
    }

    const tripEntries = allEntries
      .filter((e) => e.submissionsCount > 0)
      .sort((a, b) => {
        if (b.confirmedTrips !== a.confirmedTrips) {
          return b.confirmedTrips - a.confirmedTrips;
        }
        if (b.pendingCount !== a.pendingCount) {
          return b.pendingCount - a.pendingCount;
        }
        return b.submissionsCount - a.submissionsCount;
      });

    const judgeEntries = allEntries
      .filter((e) => (e.votesCast ?? 0) > 0)
      .sort((a, b) => {
        const va = a.votesCast ?? 0;
        const vb = b.votesCast ?? 0;
        if (vb !== va) return vb - va;
        return b.confirmedTrips - a.confirmedTrips;
      });

    const topEntries = tripEntries.slice(0, 50);
    const topJudges = judgeEntries.slice(0, 50);
    const currentVotesCast = currentPlayerRow
      ? votesCastByPlayer.get(currentPlayerRow.id) ?? 0
      : 0;
    const currentPlayer: LeaderboardEntry | null = currentPlayerRow
      ? allEntries.find((e) => e.playerId === currentPlayerRow!.id) ?? {
          playerId: currentPlayerRow.id,
          nickname: currentPlayerRow.nickname,
          confirmedTrips: 0,
          pendingCount: 0,
          submissionsCount: 0,
          votesCast: currentVotesCast,
          rankTitle: getPlayerRankTitle(0, currentVotesCast),
          isCurrentPlayer: true,
        }
      : null;

    return NextResponse.json(
      {
        configured: true,
        migrationNeeded: false,
        entries: topEntries,
        judgeEntries: topJudges,
        currentPlayer,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const migrationNeeded = /players|status|verdict|PGRST205|42P01|42703/i.test(
      msg,
    );
    return NextResponse.json(
      {
        configured: true,
        migrationNeeded,
        entries: [],
        currentPlayer: null,
        error: migrationNeeded
          ? "Run supabase/trip_the_voice_migration.sql in Supabase SQL Editor first."
          : msg,
      },
      { status: migrationNeeded ? 503 : 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
