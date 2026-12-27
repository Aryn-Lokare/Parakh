"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { LANGUAGE_LABELS, type LanguageKey } from "@/lib/types";

interface ReviewItem {
  sentenceId: string;
  text: string;
  language: LanguageKey;
  status: string;
  safetyStatus: string;
  authorNickname: string;
  createdAt: string;
  reportCount: number;
  unfairVoteCount: number;
  reportReasons: string[];
  audioUrl: string | null;
  saarasTranscript: string | null;
}

export default function ReviewPage() {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/review", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.status === 503 || data?.configured === false) {
          setConfigured(false);
          setAuthError(data?.error ?? "Moderation password is not configured.");
          return;
        }
        if (res.status === 401 || !data?.authenticated) {
          setAuthenticated(false);
          return;
        }
        setAuthenticated(true);
        setItems(data.items ?? []);
      })
      .catch(() => {
        if (active) setAuthError("Network error while loading moderation queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error ?? "Login failed.");
        return;
      }
      setPassword("");
      setLoading(true);
      setReloadNonce((n) => n + 1);
    } catch {
      setAuthError("Network error while signing in.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setAuthenticated(false);
    setItems([]);
  };

  const handleDecision = async (
    sentenceId: string,
    decision: "approve" | "reject",
  ) => {
    setBusyId(sentenceId);
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decide", sentenceId, decision }),
      });
      if (res.ok) {
        setItems((prev) => prev.filter((item) => item.sentenceId !== sentenceId));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-20">
      <div className="max-w-[720px] mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
            Moderation review.{" "}
            <span className="text-[var(--color-stone)]">
              Unsure and reported sentences
            </span>
          </h1>
          <p className="mt-3 text-base text-muted">
            Sentences flagged unsure or hidden after 2 reports wait here before
            appearing on /vote.
          </p>
        </div>

        {authenticated && (
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center min-h-[44px] text-sm text-[var(--color-stone)] hover:text-ink underline underline-offset-4 whitespace-nowrap cursor-pointer self-start sm:self-end"
          >
            Lock review
          </button>
        )}
      </div>

      <div className="mt-10 max-w-[720px] mx-auto space-y-6">
        {loading ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-8 text-base text-muted">
            Checking review session…
          </div>
        ) : !configured ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Review password not configured
            </h2>
            <p className="text-base text-muted">{authError}</p>
          </div>
        ) : !authenticated ? (
          <form
            onSubmit={handleLogin}
            className="rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Enter review password
            </h2>
            <div>
              <label
                htmlFor="review-password-input"
                className="block text-sm font-medium text-ink mb-2"
              >
                Password
              </label>
              <input
                id="review-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter REVIEW_PASSWORD"
                className="w-full h-12 rounded-[var(--radius-well)] border border-rule bg-paper px-4 text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-focus"
              />
            </div>

            {authError && (
              <p className="text-sm text-[var(--color-error)]" role="alert">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={!password}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-7 min-h-[48px] whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Open review queue
            </button>
          </form>
        ) : items.length === 0 ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-4">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Review queue is clear
            </h2>
            <p className="text-base text-muted">
              No unsure or reported player sentences are waiting right now.
            </p>
            <Link
              href="/vote"
              className="inline-flex items-center justify-center rounded-pill border border-rule bg-paper hover:border-[var(--color-stone)] px-5 min-h-[44px] text-sm font-medium text-[var(--color-stone)]"
            >
              Go to /vote
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article
                key={item.sentenceId}
                className="rounded-card border border-rule bg-surface shadow-card p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
                  <span>
                    {LANGUAGE_LABELS[item.language]} by {item.authorNickname}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 num">
                    <span>Status: {item.status}</span>
                    <span>Safety: {item.safetyStatus}</span>
                    <span>Reports: {item.reportCount}</span>
                    <span>Unfair: {item.unfairVoteCount}</span>
                  </div>
                </div>

                <p className="text-lg leading-[1.5] text-ink break-words">
                  {item.text}
                </p>

                {item.audioUrl && (
                  <AudioPlayer
                    key={item.sentenceId}
                    label="Play clip"
                    src={item.audioUrl}
                  />
                )}

                {item.saarasTranscript && (
                  <p className="text-xs text-muted">
                    Saaras heard: {item.saarasTranscript}
                  </p>
                )}

                {item.reportReasons.length > 0 && (
                  <p className="text-xs text-[var(--color-error)]">
                    Report notes: {item.reportReasons.join("; ")}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busyId === item.sentenceId}
                    onClick={() => handleDecision(item.sentenceId, "approve")}
                    className="rounded-pill bg-[var(--color-stone)] text-[var(--color-on-stone)] text-sm font-medium px-5 min-h-[44px] cursor-pointer hover:opacity-90 disabled:opacity-50"
                  >
                    Approve to public
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.sentenceId}
                    onClick={() => handleDecision(item.sentenceId, "reject")}
                    className="rounded-pill bg-[var(--color-clay-soft)] text-[var(--color-clay)] hover:bg-paper-2 text-sm font-medium px-5 min-h-[44px] cursor-pointer disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
