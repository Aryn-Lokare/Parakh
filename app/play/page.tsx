"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { countWords, MAX_SENTENCE_CHARS } from "@/lib/game-validation";
import { LANGUAGES, LANGUAGE_LABELS, type LanguageKey } from "@/lib/types";

interface SubmissionResult {
  sentenceId: string;
  text: string;
  language: LanguageKey;
  status: string;
  outcome?: string;
  audioUrl: string | null;
  saarasTranscript: string | null;
  saarasFlagged: boolean;
  duplicate?: boolean;
}

const EXAMPLE_BY_LANG: Record<LanguageKey, string> = {
  hindi: "अरे, इसकी कीमत ₹1,250 कैसे हो गई?",
  marathi: "आपली बैठक 05/03/26 ला होईल.",
  hinglish: "Account se ₹1,25,000 debit ho gaye.",
  marathi_english: "Tumcha OTP 0092 aahe.",
};

export default function PlayPage() {
  const [language, setLanguage] = useState<LanguageKey>("hindi");
  const [text, setText] = useState<string>(EXAMPLE_BY_LANG.hindi);
  const [shots, setShots] = useState<number>(5);
  const [dailyCapReached, setDailyCapReached] = useState(false);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [loadingState, setLoadingState] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<SubmissionResult | null>(
    null,
  );
  const [recent, setRecent] = useState<SubmissionResult[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/play/state", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!active) return;
        if (json?.migrationNeeded) {
          setMigrationNeeded(true);
          return;
        }
        if (res.ok && json?.player) {
          setShots(json.player.shots);
          setDailyCapReached(Boolean(json.dailyCapReached));
          setRecent(json.recentSubmissions ?? []);
        }
      })
      .catch(() => {
        // Keep default fallback state
      })
      .finally(() => {
        if (active) setLoadingState(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLanguageChange = (nextLang: LanguageKey) => {
    setLanguage(nextLang);
    if (
      !text.trim() ||
      Object.values(EXAMPLE_BY_LANG).includes(text.trim())
    ) {
      setText(EXAMPLE_BY_LANG[nextLang]);
    }
  };

  const wordCount = countWords(text);
  const canSubmit =
    !loadingState &&
    !migrationNeeded &&
    !dailyCapReached &&
    shots > 0 &&
    !submitting &&
    wordCount >= 3 &&
    text.trim().length <= MAX_SENTENCE_CHARS;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }),
      });

      const data = await res.json();
      if (typeof data?.shotsLeft === "number") {
        setShots(data.shotsLeft);
      }

      if (!res.ok) {
        if (data?.code === "daily_cap_reached") {
          setDailyCapReached(true);
        }
        setErrorMsg(data?.error ?? "Unable to generate audio. Try again.");
        return;
      }

      const result: SubmissionResult = {
        sentenceId: data.sentenceId,
        text: data.text,
        language: data.language,
        status: data.status,
        outcome:
          data.status === "review"
            ? "Waiting for review (private)"
            : "Pending (0/3 votes)",
        audioUrl: data.audioUrl,
        saarasTranscript: data.saarasTranscript ?? null,
        saarasFlagged: Boolean(data.saarasFlagged),
        duplicate: Boolean(data.duplicate),
      };

      setLatestResult(result);
      if (!data.duplicate) {
        setRecent((prev) => [
          result,
          ...prev.filter((item) => item.sentenceId !== result.sentenceId),
        ]);
      }
    } catch {
      setErrorMsg("Network error while generating voice. Your text is saved.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-[760px]">
        <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
          Trip the voice.{" "}
          <span className="text-muted">Hear it read back</span>
        </h1>
        <p className="mt-3 text-base text-muted">
          The voice reads your sentence unchanged, without translation. Your
          sentence may be shown publicly; do not include personal details.
        </p>
      </div>

      <div className="mt-10 max-w-[760px] space-y-8">
        {migrationNeeded ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Run database migration to enable /play
            </h2>
            <p className="text-base text-muted">
              Run <code className="text-sm text-ink">supabase/trip_the_voice_migration.sql</code>{" "}
              in your Supabase SQL Editor, then reload this page.
            </p>
          </div>
        ) : (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Language pills */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-sm font-medium text-ink">
                    Choose the sentence language
                  </p>
                  <span className="text-sm text-muted num">
                    {loadingState
                      ? "Loading shots…"
                      : dailyCapReached
                        ? "New shots tomorrow"
                        : `${shots} shots left`}
                  </span>
                </div>

                <div
                  className="flex flex-wrap gap-2.5"
                  role="group"
                  aria-label="Choose language"
                >
                  {LANGUAGES.map((lang) => {
                    const active = language === lang.key;
                    return (
                      <button
                        key={lang.key}
                        type="button"
                        onClick={() => handleLanguageChange(lang.key)}
                        className={`rounded-pill px-5 py-2 text-sm font-normal whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px ${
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
              </div>

              {/* Sentence Input */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="play-sentence-input"
                    className="text-sm font-medium text-ink"
                  >
                    Your tricky sentence
                  </label>
                  <span className="text-xs text-muted num">
                    {wordCount} words, {text.trim().length}/{MAX_SENTENCE_CHARS} chars
                  </span>
                </div>

                <textarea
                  id="play-sentence-input"
                  rows={3}
                  maxLength={MAX_SENTENCE_CHARS}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write at least 3 words with numbers, dates, abbreviations, or code-mixing"
                  className="w-full rounded-[var(--radius-well)] border border-rule bg-surface p-4 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-focus resize-y"
                />
              </div>

              {errorMsg && (
                <p className="text-sm text-accent" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-xs text-muted">
                  {dailyCapReached
                    ? "New shots tomorrow. Voting on /vote stays open."
                    : shots <= 0
                      ? "Out of shots. Vote on 5 sentences in /vote to earn 1 more shot."
                      : wordCount < 3
                        ? "Write at least 3 words to generate."
                        : "Runs safety check, then generates one voice clip."}
                </span>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting ? "Generating…" : "Generate voice"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Latest generated result */}
        {latestResult && (
          <section className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                {latestResult.duplicate
                  ? "Already tested earlier (no shot spent)"
                  : "Generated voice clip"}
              </h2>
              <span className="text-xs text-muted">
                {LANGUAGE_LABELS[latestResult.language]}
              </span>
            </div>

            <div className="rounded-[var(--radius-well)] bg-paper-2 p-5">
              <p className="text-lg leading-[1.55] text-ink break-words">
                {latestResult.text}
              </p>
            </div>

            {latestResult.audioUrl ? (
              <AudioPlayer
                key={latestResult.sentenceId}
                label="Play voice clip"
                src={latestResult.audioUrl}
              />
            ) : (
              <p className="text-sm text-accent">
                Audio clip unavailable for playback.
              </p>
            )}

            {latestResult.status === "review" && (
              <p className="text-sm text-muted">
                Held for quick review. You can hear it now, and it stays private
                until approved.
              </p>
            )}

            {latestResult.saarasTranscript && (
              <div className="rounded-[var(--radius-well)] bg-paper-2 p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">
                    Saaras auto-check
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      latestResult.saarasFlagged ? "text-accent" : "text-ink-2"
                    }`}
                  >
                    {latestResult.saarasFlagged
                      ? "Flagged mismatch"
                      : "Passed check"}
                  </span>
                </div>
                <p className="text-sm text-muted break-words">
                  Saaras heard: {latestResult.saarasTranscript}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Recent submissions by this player */}
        {recent.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-rule">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Your recent sentences
            </h2>
            <div className="space-y-3">
              {recent.map((item) => (
                <div
                  key={item.sentenceId}
                  className="rounded-card border border-rule bg-surface p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>{LANGUAGE_LABELS[item.language]}</span>
                    <span>{item.outcome ?? `Status: ${item.status}`}</span>
                  </div>
                  <p className="text-base text-ink break-words">{item.text}</p>
                  {item.audioUrl && (
                    <AudioPlayer
                      key={`recent-${item.sentenceId}`}
                      label="Play clip"
                      src={item.audioUrl}
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <div>
          <Link
            href="/vote"
            className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Go to blind voting
          </Link>
        </div>
      </div>
    </div>
  );
}
