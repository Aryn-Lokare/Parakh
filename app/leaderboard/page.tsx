"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LeaderboardEntry, LeaderboardResponse } from "@/lib/types";

type LeaderboardTab = "trippers" | "judges";

export default function LeaderboardPage() {
  const [loading, setLoading] = useState(true);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [judgeEntries, setJudgeEntries] = useState<LeaderboardEntry[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<LeaderboardEntry | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<LeaderboardTab>("trippers");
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
        setJudgeEntries(data.judgeEntries ?? []);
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

  const displayedEntries = activeTab === "trippers" ? entries : judgeEntries;

  return (
    <div className="max-w-[960px] mx-auto px-5 md:px-8 py-12 md:py-20">
      <div className="max-w-[760px] mx-auto text-center space-y-5">
        <div className="space-y-3">
          <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
            Leaderboard.{" "}
            <span className="text-[var(--color-stone)]">
              Confirmed voice trips
            </span>
          </h1>
          <p className="text-base text-muted">
            A trip counts as 1 point once at least 3 other listeners judge the
            clip and more than half mark something wrong.
          </p>
        </div>

        <div className="flex justify-center">
          <Link
            href="/play"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-7 min-h-[48px] shrink-0 whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
          >
            Play again
          </Link>
        </div>
      </div>

      <div className="mt-12 space-y-8">
        {currentPlayer && (
          <div className="max-w-[820px] mx-auto rounded-card border border-rule bg-[var(--color-sage-pale)]/60 p-6 md:p-7 flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left animate-fade-rise">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--color-olive)]">
                Your standing
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <p className="text-xl font-medium text-ink">
                  {currentPlayer.nickname}
                </p>
                {currentPlayer.rankTitle && (
                  <span className="rounded-pill bg-surface border border-rule px-3 py-0.5 text-xs font-medium text-[var(--color-stone)]">
                    {currentPlayer.rankTitle}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-5 sm:gap-8 text-center num w-full sm:w-auto">
              <div>
                <p className="text-xs text-[var(--color-stone)]">
                  Confirmed trips
                </p>
                <p className="mt-1 text-2xl font-medium text-ink">
                  {currentPlayer.confirmedTrips}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--color-stone)]">Pending</p>
                <p className="mt-1 text-2xl font-medium text-ink">
                  {currentPlayer.pendingCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--color-stone)]">Sentences</p>
                <p className="mt-1 text-2xl font-medium text-ink">
                  {currentPlayer.submissionsCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--color-stone)]">Votes cast</p>
                <p className="mt-1 text-2xl font-medium text-ink">
                  {currentPlayer.votesCast ?? 0}
                </p>
              </div>
            </div>
          </div>
        )}

        {!migrationNeeded && !loading && !errorMsg && (
          <div
            className="flex flex-wrap items-center justify-center gap-2.5"
            role="group"
            aria-label="Leaderboard view"
          >
            <button
              type="button"
              onClick={() => setActiveTab("trippers")}
              className={`rounded-pill px-5 min-h-[42px] text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                activeTab === "trippers"
                  ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                  : "bg-surface border border-rule text-[var(--color-stone)] hover:bg-paper-2"
              }`}
            >
              Top trippers
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("judges")}
              className={`rounded-pill px-5 min-h-[42px] text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                activeTab === "judges"
                  ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                  : "bg-surface border border-rule text-[var(--color-stone)] hover:bg-paper-2"
              }`}
            >
              Top judges
            </button>
          </div>
        )}

        {migrationNeeded ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 text-center space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Leaderboard setup pending
            </h2>
            <p className="text-base text-muted">
              Complete the database setup, then reload this page.
            </p>
          </div>
        ) : loading ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-8 text-center text-base text-muted">
            Loading leaderboard…
          </div>
        ) : errorMsg ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 text-center">
            <p className="text-base text-[var(--color-error)]" role="alert">
              {errorMsg}
            </p>
          </div>
        ) : displayedEntries.length === 0 ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 text-center space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              {activeTab === "trippers"
                ? "No submissions scored yet"
                : "No votes recorded yet"}
            </h2>
            <p className="text-base text-muted">
              {activeTab === "trippers"
                ? "Submit a tricky sentence and invite listeners to confirm trips."
                : "Listen to clips and cast votes to climb the judges table."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/play"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
              >
                Play again
              </Link>
              <Link
                href="/vote"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill border border-[var(--color-stone)] bg-surface hover:bg-paper text-[var(--color-stone)] text-sm font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Vote on clips
              </Link>
            </div>
          </div>
        ) : (
          <div className="max-w-[880px] mx-auto rounded-card border border-rule bg-surface shadow-card overflow-hidden">
            {/* Mobile stacked rows: fits cleanly with zero horizontal scroll */}
            <div className="sm:hidden divide-y divide-rule">
              {displayedEntries.map((entry, idx) => (
                <div
                  key={`mobile-${activeTab}-${entry.playerId}`}
                  className={`p-4 space-y-3 ${
                    entry.isCurrentPlayer
                      ? "bg-[var(--color-gold-pale)]/40"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-medium text-muted num shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-medium text-ink truncate">
                        {entry.nickname}
                      </span>
                      {entry.isCurrentPlayer && (
                        <span className="text-xs text-[var(--color-olive)] shrink-0">
                          (You)
                        </span>
                      )}
                    </div>
                    {entry.rankTitle && (
                      <span className="rounded-pill bg-paper border border-rule px-2.5 py-0.5 text-xs text-[var(--color-stone)] shrink-0">
                        {entry.rankTitle}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center num">
                    {activeTab === "trippers" ? (
                      <>
                        <div>
                          <p className="text-xs text-muted">Trips</p>
                          <p className="text-sm font-medium text-ink">
                            {entry.confirmedTrips}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted">Pending</p>
                          <p className="text-sm text-muted">
                            {entry.pendingCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted">Sentences</p>
                          <p className="text-sm text-muted">
                            {entry.submissionsCount}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <p className="text-xs text-muted">Votes</p>
                          <p className="text-sm font-medium text-ink">
                            {entry.votesCast ?? 0}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted">Trips</p>
                          <p className="text-sm text-muted">
                            {entry.confirmedTrips}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted">Sentences</p>
                          <p className="text-sm text-muted">
                            {entry.submissionsCount}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <table className="hidden sm:table w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule text-xs font-medium text-muted">
                  <th className="py-4 px-5">Rank</th>
                  <th className="py-4 px-5">Player</th>
                  {activeTab === "trippers" ? (
                    <>
                      <th className="py-4 px-5 text-right">Confirmed trips</th>
                      <th className="py-4 px-5 text-right">Pending</th>
                      <th className="py-4 px-5 text-right">Sentences</th>
                    </>
                  ) : (
                    <>
                      <th className="py-4 px-5 text-right">Votes cast</th>
                      <th className="py-4 px-5 text-right">Confirmed trips</th>
                      <th className="py-4 px-5 text-right">Sentences</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-sm">
                {displayedEntries.map((entry, idx) => (
                  <tr
                    key={`${activeTab}-${entry.playerId}`}
                    className={
                      entry.isCurrentPlayer
                        ? "bg-[var(--color-gold-pale)]/40"
                        : ""
                    }
                  >
                    <td className="py-4 px-5 text-muted num">{idx + 1}</td>
                    <td className="py-4 px-5 font-medium text-ink">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{entry.nickname}</span>
                        {entry.isCurrentPlayer && (
                          <span className="text-xs text-[var(--color-olive)]">
                            (You)
                          </span>
                        )}
                        {entry.rankTitle && (
                          <span className="rounded-pill bg-paper border border-rule px-2.5 py-0.5 text-xs font-normal text-[var(--color-stone)]">
                            {entry.rankTitle}
                          </span>
                        )}
                      </div>
                    </td>
                    {activeTab === "trippers" ? (
                      <>
                        <td className="py-4 px-5 text-right font-medium text-ink num">
                          {entry.confirmedTrips}
                        </td>
                        <td className="py-4 px-5 text-right text-muted num">
                          {entry.pendingCount}
                        </td>
                        <td className="py-4 px-5 text-right text-muted num">
                          {entry.submissionsCount}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-4 px-5 text-right font-medium text-ink num">
                          {entry.votesCast ?? 0}
                        </td>
                        <td className="py-4 px-5 text-right text-muted num">
                          {entry.confirmedTrips}
                        </td>
                        <td className="py-4 px-5 text-right text-muted num">
                          {entry.submissionsCount}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-6 pt-2">
          <Link
            href="/play"
            className="inline-flex items-center min-h-[44px] text-sm text-[var(--color-stone)] hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Play again
          </Link>
          <Link
            href="/vote"
            className="inline-flex items-center min-h-[44px] text-sm text-[var(--color-stone)] hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Vote on sentences
          </Link>
        </div>
      </div>
    </div>
  );
}
