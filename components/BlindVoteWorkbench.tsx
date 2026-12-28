"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShotProgressPips } from "@/components/ShotProgressPips";
import { VotingCard, type VoteOutcomeStats } from "@/components/VotingCard";
import { isSoundMuted, setSoundMuted } from "@/lib/sound-cues";
import {
  LANGUAGES,
  VOTES_PER_BONUS_SHOT,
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
  const [muted, setMuted] = useState(false);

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
      setMuted(isSoundMuted());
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
        : nextTotal % VOTES_PER_BONUS_SHOT,
    );
    if (typeof stats?.shotsLeft === "number") {
      setPlayerShots(stats.shotsLeft);
    }
    if ((stats?.awardedShots ?? 0) > 0) {
      setBonusBanner(
        `+${stats?.awardedShots} shot earned! You are ready to submit another sentence.`,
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
  const votesNeededForNextShot =
    VOTES_PER_BONUS_SHOT - (votesTowardNextShot % VOTES_PER_BONUS_SHOT);

  return (
    <div>
      {/* Calm Language Selector */}
      <div className="max-w-[820px] mx-auto text-center">
        <p className="text-lg md:text-[21px] leading-[1.4] text-ink font-normal">
          Which languages are you comfortable with?
        </p>

        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-2.5"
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
                className={`rounded-pill px-5 min-h-[44px] text-sm md:text-base font-medium whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px ${
                  active
                    ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                    : "bg-surface border border-rule text-[var(--color-stone)] hover:bg-paper-2"
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>

        {/* Clean controls & shot progress */}
        <div className="mt-6 pt-5 border-t border-rule flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <label className="inline-flex items-center gap-2 rounded-pill bg-surface border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-sm text-ink cursor-pointer transition-colors duration-150">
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

          <button
            type="button"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              setSoundMuted(nextMuted);
            }}
            className="inline-flex items-center rounded-pill bg-surface border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-xs font-medium text-[var(--color-stone)] cursor-pointer transition-colors duration-150"
          >
            {muted ? "Sound muted" : "Sound cues on"}
          </button>

          <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted num">
            <ShotProgressPips
              votesTowardNextShot={votesTowardNextShot}
              showShotsCount={false}
            />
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
      <div className="mt-10 space-y-8">
        {playerShots === 0 && (
          <div className="max-w-[820px] mx-auto rounded-card border border-rule bg-[var(--color-clay-soft)] p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left animate-fade-rise">
            <div>
              <p className="text-base font-medium text-ink">
                No shots left to submit
              </p>
              <p className="text-sm text-[var(--color-stone)] num">
                Vote on {votesNeededForNextShot} more{" "}
                {votesNeededForNextShot === 1 ? "clip" : "clips"} to earn your
                next shot.
              </p>
            </div>
            <span className="rounded-pill bg-surface border border-rule px-4 py-1.5 text-xs font-medium text-ink num">
              {votesTowardNextShot % VOTES_PER_BONUS_SHOT} /{" "}
              {VOTES_PER_BONUS_SHOT} votes
            </span>
          </div>
        )}

        {/* Peak-End Celebration Milestone at 10+ votes */}
        {playerTotalVotes >= 10 && (
          <div className="max-w-[820px] mx-auto rounded-card bg-[var(--color-ink-band-soft)] text-[var(--color-on-dark)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-center sm:text-left animate-peak-pop">
            <div className="space-y-1">
              <p className="text-lg font-medium num">
                {playerTotalVotes} clips judged
              </p>
              <p className="text-sm text-[var(--color-mute)]">
                Your verdicts help surface real voice slips. Check the live
                standings or submit another sentence.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 shrink-0">
              <Link
                href="/leaderboard"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
              >
                See leaderboard
              </Link>
              <Link
                href="/play"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-paper text-[var(--color-stone)] hover:bg-paper-2 text-sm md:text-base font-medium px-5 min-h-[44px] whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Play again
              </Link>
            </div>
          </div>
        )}

        {bonusBanner && (
          <div className="max-w-[820px] mx-auto rounded-card border border-rule bg-[var(--color-sage-pale)] px-5 py-4 flex flex-wrap items-center justify-center sm:justify-between gap-3 text-center animate-peak-pop">
            <span className="text-sm font-medium text-[var(--color-olive)]">
              {bonusBanner}
            </span>
            <Link
              href="/play"
              className="text-sm font-medium text-ink underline underline-offset-4 whitespace-nowrap"
            >
              Go to Play
            </Link>
          </div>
        )}

        {!configured ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 text-center space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Voting temporarily unavailable
            </h2>
            <p className="text-base text-muted">
              Database connection is not configured yet.
            </p>
          </div>
        ) : loading ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-8 text-center text-base text-muted">
            Loading voice clips…
          </div>
        ) : errorMsg ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 text-center space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Could not load voice clips
            </h2>
            <p className="text-base text-[var(--color-error)]" role="alert">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center justify-center rounded-pill bg-[var(--color-stone)] text-[var(--color-on-stone)] text-sm font-medium px-6 min-h-[44px] whitespace-nowrap cursor-pointer transition-opacity duration-150 hover:opacity-90 active:translate-y-px"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 text-center space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              No clips left to vote on here
            </h2>
            <p className="text-base text-muted">
              Try another language above or submit your own tricky sentence for
              other listeners to judge.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/play"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
              >
                Submit a tricky sentence
              </Link>
              <Link
                href="/leaderboard"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill border border-[var(--color-stone)] bg-surface hover:bg-paper text-[var(--color-stone)] text-sm font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                See leaderboard
              </Link>
            </div>
          </div>
        ) : (
          <>
            {feedMode === "csv_fallback" && (
              <p className="text-sm text-muted text-center">
                No new player sentences left here. Extra voice pairs are shown
                so you can keep earning shots.
              </p>
            )}

            <div
              className={
                items.length === 1
                  ? "max-w-[560px] mx-auto"
                  : "grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8"
              }
            >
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
              <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(page - 1)}
                  className="rounded-pill border border-rule bg-surface text-[var(--color-stone)] text-sm font-medium px-5 min-h-[44px] whitespace-nowrap cursor-pointer transition-colors duration-150 hover:border-[var(--color-stone)] hover:bg-paper-2 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed"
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
                  className="rounded-pill border border-rule bg-surface text-[var(--color-stone)] text-sm font-medium px-5 min-h-[44px] whitespace-nowrap cursor-pointer transition-colors duration-150 hover:border-[var(--color-stone)] hover:bg-paper-2 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed"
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
