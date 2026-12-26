"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LeaderboardEntry, LeaderboardResponse } from "@/lib/types";

export default function LeaderboardPage() {
  const [loading, setLoading] = useState(true);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<LeaderboardEntry | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/leaderboard", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as LeaderboardResponse & {
          error?: string;
        };
        if (!active) return;
        if (data?.migrationNeeded) {
          setMigrationNeeded(true);
          return;
        }
        if (!res.ok) {
          setErrorMsg(data?.error ?? "Unable to load leaderboard.");
          return;
        }
        setEntries(data.entries ?? []);
        setCurrentPlayer(data.currentPlayer ?? null);
      })
      .catch(() => {
        if (active) setErrorMsg("Network error while loading leaderboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-[760px]">
          <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
            Leaderboard.{" "}
            <span className="text-muted">Confirmed voice trips</span>
          </h1>
          <p className="mt-3 text-base text-muted">
            A trip counts as 1 point once at least 3 other listeners judge the
            clip and more than half mark something wrong.
          </p>
        </div>

        <Link
          href="/play"
          className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-6 py-3 shrink-0 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
        >
          Play again
        </Link>
      </div>

      <div className="mt-10 space-y-6">
        {currentPlayer && (
          <div className="rounded-card border border-rule bg-paper-2 p-5 md:p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-muted">Your standing</p>
              <p className="mt-1 text-lg font-medium text-ink">
                {currentPlayer.nickname}
              </p>
            </div>
            <div className="flex flex-wrap gap-6 num">
              <div>
                <p className="text-xs text-muted">Confirmed trips</p>
                <p className="text-xl font-medium text-accent">
                  {currentPlayer.confirmedTrips}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Pending</p>
                <p className="text-xl font-medium text-ink">
                  {currentPlayer.pendingCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Sentences</p>
                <p className="text-xl font-medium text-ink">
                  {currentPlayer.submissionsCount}
                </p>
              </div>
            </div>
          </div>
        )}

        {migrationNeeded ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Run database migration to enable /leaderboard
            </h2>
            <p className="text-base text-muted">
              Run{" "}
              <code className="text-sm text-ink">
                supabase/trip_the_voice_migration.sql
              </code>{" "}
              in your Supabase SQL Editor, then reload this page.
            </p>
          </div>
        ) : loading ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-8 text-base text-muted">
            Loading leaderboard…
          </div>
        ) : errorMsg ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8">
            <p className="text-base text-accent" role="alert">
              {errorMsg}
            </p>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              No submissions scored yet
            </h2>
            <p className="text-base text-muted">
              Submit a tricky sentence on /play and invite listeners on /vote to
              confirm trips.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/play"
                className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Play again
              </Link>
              <Link
                href="/vote"
                className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-ink text-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Judge on /vote
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-card border border-rule bg-surface shadow-card overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule text-xs font-medium text-muted">
                  <th className="py-4 px-5">Rank</th>
                  <th className="py-4 px-5">Player</th>
                  <th className="py-4 px-5 text-right">Confirmed trips</th>
                  <th className="py-4 px-5 text-right">Pending</th>
                  <th className="py-4 px-5 text-right">Sentences</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-sm">
                {entries.map((entry, idx) => (
                  <tr
                    key={entry.playerId}
                    className={entry.isCurrentPlayer ? "bg-paper-2" : ""}
                  >
                    <td className="py-4 px-5 text-muted num">{idx + 1}</td>
                    <td className="py-4 px-5 font-medium text-ink">
                      {entry.nickname}
                      {entry.isCurrentPlayer && (
                        <span className="ml-2 text-xs text-accent">(You)</span>
                      )}
                    </td>
                    <td className="py-4 px-5 text-right font-medium text-ink num">
                      {entry.confirmedTrips}
                    </td>
                    <td className="py-4 px-5 text-right text-muted num">
                      {entry.pendingCount}
                    </td>
                    <td className="py-4 px-5 text-right text-muted num">
                      {entry.submissionsCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap gap-6 pt-2">
          <Link
            href="/play"
            className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Play again
          </Link>
          <Link
            href="/vote"
            className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Vote on sentences
          </Link>
        </div>
      </div>
    </div>
  );
}
