"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VotingCard } from "@/components/VotingCard";
import {
  LANGUAGES,
  type BallotFeedResponse,
  type BlindBallot,
  type LanguageCounts,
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
  onlyFlagged: boolean;
  onlyUnvoted: boolean;
  onlyEmotion: boolean;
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
      flagged: params.onlyFlagged ? "1" : "0",
      unvoted: params.onlyUnvoted ? "1" : "0",
      emotion: params.onlyEmotion ? "1" : "0",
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
      : "all";

  const [language, setLanguage] = useState<LanguageFilterKey>(defaultLang);
  const [page, setPage] = useState(1);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [onlyUnvoted, setOnlyUnvoted] = useState(false);
  const [onlyEmotion, setOnlyEmotion] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [items, setItems] = useState<BlindBallot[]>([]);
  const [counts, setCounts] = useState<LanguageCounts>({
    all: 0,
    hindi: 0,
    marathi: 0,
    hinglish: 0,
    marathi_english: 0,
  });
  const [totalMatching, setTotalMatching] = useState(0);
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
      onlyFlagged,
      onlyUnvoted,
      onlyEmotion,
      sessionId: sid,
    }).then((res) => {
      if (cancelled) return;
      setSessionId(sid);
      setConfigured(res.configured);
      setErrorMsg(res.errorMsg);
      if (res.data) {
        setItems(res.data.items);
        setCounts(res.data.counts);
        setTotalMatching(res.data.totalMatching);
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
  }, [language, page, onlyFlagged, onlyUnvoted, onlyEmotion, reloadNonce]);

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

  const handleVoted = (sentenceId: string, awardedShots = 0) => {
    setItems((prev) =>
      prev.map((it) =>
        it.sentenceId === sentenceId ? { ...it, alreadyVoted: true } : it,
      ),
    );
    if (awardedShots > 0) {
      setBonusBanner(
        `+${awardedShots} shot earned on /play for voting on 5 sentences.`,
      );
    }
  };

  const handleReported = (sentenceId: string, hidden: boolean) => {
    if (hidden) {
      setItems((prev) => prev.filter((it) => it.sentenceId !== sentenceId));
    }
  };

  const filterButtons: { key: LanguageFilterKey; label: string }[] = [
    { key: "all", label: "All" },
    ...LANGUAGES.map((l) => ({ key: l.key as LanguageFilterKey, label: l.label })),
  ];

  const startIdx = totalMatching === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(page * PAGE_SIZE, totalMatching);
  const votedOnPage = items.filter((it) => it.alreadyVoted).length;

  return (
    <div>
      {/* Language Selector with live DB counts */}
      <div>
        <p className="text-lg md:text-[21px] leading-[1.4] text-ink font-normal">
          which language are you comfortable with ?
        </p>

        <div
          className="mt-5 flex flex-wrap gap-3"
          role="group"
          aria-label="Filter voting cards by language"
        >
          {filterButtons.map((lang) => {
            const active = language === lang.key;
            const count = counts[lang.key];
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
                {count > 0 && (
                  <span className="ml-2 opacity-75 num">({count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Filter toggles + live range */}
        <div className="mt-5 pt-5 border-t border-rule flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-pill bg-paper-2 hover:bg-paper-3 px-4 py-2 text-sm text-ink cursor-pointer transition-colors duration-150">
              <input
                type="checkbox"
                checked={onlyFlagged}
                onChange={(e) => {
                  setLoading(true);
                  setPage(1);
                  setOnlyFlagged(e.target.checked);
                }}
                className="accent-accent w-4 h-4"
              />
              <span>Saaras flagged only</span>
            </label>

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

            <label className="inline-flex items-center gap-2 rounded-pill bg-paper-2 hover:bg-paper-3 px-4 py-2 text-sm text-ink cursor-pointer transition-colors duration-150">
              <input
                type="checkbox"
                checked={onlyEmotion}
                onChange={(e) => {
                  setLoading(true);
                  setPage(1);
                  setOnlyEmotion(e.target.checked);
                }}
                className="accent-accent w-4 h-4"
              />
              <span>Emotion only</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted num">
            {items.length > 0 && (
              <span>
                {votedOnPage} of {items.length} voted
              </span>
            )}
            <span>
              {totalMatching === 0
                ? "0 matching sentences"
                : `Showing ${startIdx}-${endIdx} of ${totalMatching} sentences`}
            </span>
          </div>
        </div>
      </div>

      {/* Feed Body */}
      <div className="mt-8 space-y-6">
        {bonusBanner && (
          <div className="rounded-[var(--radius-well)] border border-rule bg-paper-2 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink">{bonusBanner}</span>
            <Link
              href="/play"
              className="text-sm font-medium text-accent hover:underline whitespace-nowrap"
            >
              Use your shot on /play
            </Link>
          </div>
        )}
        {!configured ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Connect Supabase to start voting
            </h2>
            <p className="text-base text-muted">
              Run your schema SQL, add Supabase and Sarvam keys in{" "}
              <code className="text-sm text-ink">.env.local</code>, and seed clips
              with <code className="text-sm text-ink">npm run seed</code>.
            </p>
          </div>
        ) : loading ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-8 text-base text-muted">
            Loading voting cards from database…
          </div>
        ) : errorMsg ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Could not load voting cards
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
              No matching voting cards found
            </h2>
            <p className="text-base text-muted">
              Try clearing a filter or switching language pills above, or open
              the failure report.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/play"
                className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Submit a tricky sentence
              </Link>
              <Link
                href="/report"
                className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-ink text-ink text-sm font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                View failure report
              </Link>
            </div>
          </div>
        ) : (
          <>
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
