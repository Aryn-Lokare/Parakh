"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VotingCard, type VoteOutcomeStats } from "@/components/VotingCard";
import {
  LANGUAGES,
  type BallotFeedResponse,
  type BlindBallot,
  type LanguageFilterKey,
  type LanguageKey,
} from "@/lib/types";

const SESSION_KEY = "parakh_voter_session";
const PAGE_SIZE = 10;

const VALID_LANG_KEYS = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

function getOrCreateSessionId(): string {
  const existing = window.localStorage.getItem(SESSION_KEY);
  if (existing && existing.length >= 8) return existing;
  const created =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(SESSION_KEY, created);
  return created;
}

async function fetchBallotFeed(params: {
  language: LanguageFilterKey;
  page: number;
  onlyUnvoted: boolean;
  sessionId: string;
}): Promise<{
  configured: boolean;
  data: BallotFeedResponse | null;
  errorMsg: string | null;
}> {
  try {
    const qs = new URLSearchParams({
      language: params.language,
      page: String(params.page),
      pageSize: String(PAGE_SIZE),
      unvoted: params.onlyUnvoted ? "1" : "0",
      sessionId: params.sessionId,
    });
    const res = await fetch(`/api/vote/list?${qs.toString()}`, {
      cache: "no-store",
    });
    const json = await res.json();

    if (res.status === 503 || json?.configured === false) {
      return { configured: false, data: null, errorMsg: null };
    }
    if (!res.ok) {
      return {
        configured: true,
        data: null,
        errorMsg: json?.error ?? "Unable to load voting cards.",
      };
    }

    return {
      configured: true,
      data: json as BallotFeedResponse,
      errorMsg: null,
    };
  } catch {
    return {
      configured: true,
      data: null,
      errorMsg: "Network error while loading voting cards.",
    };
  }
}

interface BlindVoteWorkbenchProps {
  initialLanguage?: string | null;
}

export function BlindVoteWorkbench({
  initialLanguage,
}: BlindVoteWorkbenchProps = {}) {
  const defaultLang: LanguageFilterKey =
    initialLanguage && VALID_LANG_KEYS.has(initialLanguage as LanguageKey)
      ? (initialLanguage as LanguageKey)
      : "auto";

  const [language, setLanguage] = useState<LanguageFilterKey>(defaultLang);
  const [playerLanguages, setPlayerLanguages] = useState<LanguageKey[]>([]);
  const [feedMode, setFeedMode] = useState<"visitor" | "csv_fallback">(
    "visitor",
  );
  const [playerTotalVotes, setPlayerTotalVotes] = useState(0);
  const [votesTowardNextShot, setVotesTowardNextShot] = useState(0);
  const [playerShots, setPlayerShots] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [onlyUnvoted, setOnlyUnvoted] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [items, setItems] = useState<BlindBallot[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [bonusBanner, setBonusBanner] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sid = getOrCreateSessionId();
    fetchBallotFeed({
      language,
      page,
      onlyUnvoted,
      sessionId: sid,
    }).then((res) => {
      if (cancelled) return;
      setSessionId(sid);
      setConfigured(res.configured);
      setErrorMsg(res.errorMsg);
      if (res.data) {
        setItems(res.data.items);
        setFeedMode(res.data.feedMode ?? "visitor");
        setPlayerLanguages(res.data.playerLanguages ?? []);
        if (typeof res.data.playerTotalVotes === "number") {
          setPlayerTotalVotes(res.data.playerTotalVotes);
        }
        if (typeof res.data.playerVotesTowardNextShot === "number") {
          setVotesTowardNextShot(res.data.playerVotesTowardNextShot);
        }
        if (typeof res.data.playerShots === "number") {
          setPlayerShots(res.data.playerShots);
        }
        if (language === "auto" && res.data.activeFilter) {
          setLanguage(res.data.activeFilter);
        }
        setTotalPages(res.data.totalPages);
        if (res.data.page !== page) setPage(res.data.page);
      } else {
        setItems([]);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [language, page, onlyUnvoted, reloadNonce]);

  const handleLanguageChange = (nextLang: LanguageFilterKey) => {
    if (nextLang === language) return;
    setLoading(true);
    setErrorMsg(null);
    setPage(1);
    setLanguage(nextLang);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setLoading(true);
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleVoted = (sentenceId: string, stats?: VoteOutcomeStats) => {
    setItems((prev) =>
      prev.map((it) =>
        it.sentenceId === sentenceId ? { ...it, alreadyVoted: true } : it,
      ),
    );
    const nextTotal =
      typeof stats?.totalVotes === "number"
        ? stats.totalVotes
        : playerTotalVotes + 1;
    setPlayerTotalVotes(nextTotal);
    setVotesTowardNextShot(
      typeof stats?.votesTowardNextShot === "number"
        ? stats.votesTowardNextShot
        : nextTotal % 5,
    );
    if (typeof stats?.shotsLeft === "number") {
      setPlayerShots(stats.shotsLeft);
    }
    if ((stats?.awardedShots ?? 0) > 0) {
      setBonusBanner(
        `+${stats?.awardedShots} shot earned! You now have enough to play again.`,
      );
    }
  };

  const handleReported = (sentenceId: string, hidden: boolean) => {
    if (hidden) {
      setItems((prev) => prev.filter((it) => it.sentenceId !== sentenceId));
    }
  };

  const filterButtons: { key: "my" | "all" | LanguageKey; label: string }[] = [
    ...(playerLanguages.length > 0
      ? [{ key: "my" as const, label: "My languages" }]
      : []),
    { key: "all", label: "All" },
    ...LANGUAGES.map((l) => ({ key: l.key, label: l.label })),
  ];

  const votedOnPage = items.filter((it) => it.alreadyVoted).length;
  const votesNeededForNextShot = 5 - (votesTowardNextShot % 5);

  return (
    <div>
      {/* Language Selector */}
      <div>
        <p className="text-lg md:text-[21px] leading-[1.4] text-ink font-normal">
          Which languages are you comfortable with?
        </p>

        <div
          className="mt-5 flex flex-wrap gap-3"
          role="group"
          aria-label="Filter voting cards by language"
        >
          {filterButtons.map((lang) => {
            const active =
              language === lang.key ||
              (language === "auto" && lang.key === "all");
            return (
              <button
                key={lang.key}
                type="button"
                onClick={() => handleLanguageChange(lang.key)}
                className={`rounded-pill px-5 py-2.5 text-sm md:text-base font-normal whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px ${
                  active
                    ? "bg-ink text-paper"
                    : "bg-paper-2 text-ink hover:bg-paper-3"
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>

        {/* Clean player controls & shot progress */}
        <div className="mt-5 pt-5 border-t border-rule flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-pill bg-paper-2 hover:bg-paper-3 px-4 py-2 text-sm text-ink cursor-pointer transition-colors duration-150">
              <input
                type="checkbox"
                checked={onlyUnvoted}
                onChange={(e) => {
                  setLoading(true);
                  setPage(1);
                  setOnlyUnvoted(e.target.checked);
                }}
                className="accent-accent w-4 h-4"
              />
              <span>Hide voted</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted num">
            <span>
              {votesNeededForNextShot} more{" "}
              {votesNeededForNextShot === 1 ? "vote" : "votes"} for +1 shot
            </span>
            {items.length > 0 && (
              <span>
                {votedOnPage} of {items.length} on page
              </span>
            )}
            {totalPages > 1 && (
              <span>
                Page {page} of {totalPages}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Feed Body */}
      <div className="mt-8 space-y-6">
        {playerShots === 0 && (
          <div className="rounded-card border border-rule bg-paper-2 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink">No shots left to submit</p>
              <p className="text-sm text-muted num">
                Vote on {votesNeededForNextShot} more{" "}
                {votesNeededForNextShot === 1 ? "clip" : "clips"} to earn your
                next shot.
              </p>
            </div>
            <span className="rounded-pill bg-surface border border-rule px-4 py-1.5 text-xs font-medium text-ink num">
              {votesTowardNextShot % 5} / 5 votes
            </span>
          </div>
        )}

        {playerTotalVotes >= 10 && (
          <div className="rounded-card border border-rule bg-paper-2 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-base font-medium text-ink">
                You have cast {playerTotalVotes} votes
              </p>
              <p className="text-sm text-muted">
                Check how players rank and see confirmed trips.
              </p>
            </div>
            <Link
              href="/leaderboard"
              className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-6 py-2.5 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
            >
              See leaderboard
            </Link>
          </div>
        )}

        {bonusBanner && (
          <div className="rounded-[var(--radius-well)] border border-rule bg-paper-2 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink">{bonusBanner}</span>
            <Link
              href="/play"
              className="text-sm font-medium text-accent hover:underline whitespace-nowrap"
            >
              Go to Play
            </Link>
          </div>
        )}

        {!configured ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Voting temporarily unavailable
            </h2>
            <p className="text-base text-muted">
              Database connection is not configured yet.
            </p>
          </div>
        ) : loading ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-8 text-base text-muted">
            Loading voice clips…
          </div>
        ) : errorMsg ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Could not load voice clips
            </h2>
            <p className="text-base text-accent" role="alert">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center justify-center rounded-pill bg-ink text-paper text-sm font-medium px-6 py-3 whitespace-nowrap cursor-pointer transition-opacity duration-150 hover:opacity-90 active:translate-y-px"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              No clips left to vote on here
            </h2>
            <p className="text-base text-muted">
              Try another language above or submit your own tricky sentence for
              other listeners to judge.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/play"
                className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Submit a tricky sentence
              </Link>
              <Link
                href="/leaderboard"
                className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-ink text-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                See leaderboard
              </Link>
            </div>
          </div>
        ) : (
          <>
            {feedMode === "csv_fallback" && (
              <p className="text-sm text-muted">
                No new player sentences left here. Extra voice pairs are shown
                so you can keep earning shots.
              </p>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {items.map((ballot, idx) => (
                <VotingCard
                  key={ballot.sentenceId}
                  ballot={ballot}
                  index={idx}
                  sessionId={sessionId}
                  onVoted={handleVoted}
                  onReported={handleReported}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(page - 1)}
                  className="rounded-pill border border-rule bg-surface text-ink text-sm font-medium px-5 py-2.5 whitespace-nowrap cursor-pointer transition-colors duration-150 hover:border-ink hover:bg-paper-2 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>

                <span className="text-sm text-muted num">
                  Page {page} of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => handlePageChange(page + 1)}
                  className="rounded-pill border border-rule bg-surface text-ink text-sm font-medium px-5 py-2.5 whitespace-nowrap cursor-pointer transition-colors duration-150 hover:border-ink hover:bg-paper-2 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
