"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ScrollReveal } from "@/components/ScrollReveal";
import {
  LANGUAGE_LABELS,
  MODEL_LABELS,
  type ReportSummary,
} from "@/lib/types";

export default function ReportPage() {
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/report", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.status === 503 || data?.configured === false) {
          setConfigured(false);
          return;
        }
        if (!res.ok) {
          setErrorMsg(data?.error ?? "Unable to load report.");
          return;
        }
        setReport(data.report);
      })
      .catch(() => {
        if (active) setErrorMsg("Network error while loading report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-16 text-base text-muted">
        Loading evaluation report…
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-16">
        <div className="max-w-[640px] rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
          <h1 className="font-display font-normal text-[length:var(--text-section)] leading-[1.15] text-ink">
            Report unavailable until Supabase is connected
          </h1>
          <p className="text-base text-muted">
            Run your schema SQL, add keys in{" "}
            <code className="text-sm text-ink">.env.local</code>, and seed clips
            with <code className="text-sm text-ink">npm run seed</code>.
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg || !report) {
    return (
      <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-16">
        <p className="text-base text-[var(--color-error)]" role="alert">
          {errorMsg ?? "Report could not be loaded."}
        </p>
      </div>
    );
  }

  const { totals, by_language, top_failures, visitor } = report;

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-20 space-y-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-[700px]">
          <p className="text-xs font-medium text-[var(--color-stone)] mb-2">
            For Sarvam &amp; judges
          </p>
          <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
            Voice report.{" "}
            <span className="text-[var(--color-stone)]">
              Game trips first, then CSV pairs
            </span>
          </h1>
        </div>

        <Link
          href="/vote"
          className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-7 min-h-[48px] shrink-0 whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
        >
          Cast more votes
        </Link>
      </div>

      {/* 1. Trip the Voice Game Results FIRST */}
      {visitor ? (
        <section className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.12] tracking-[-0.02em] text-ink">
                Trip the Voice game results
              </h2>
              <p className="mt-2 text-base text-muted">
                Player-submitted sentences and single-clip verdicts, reported
                separately from CSV pair comparisons.
              </p>
            </div>
            <Link
              href="/leaderboard"
              className="inline-flex items-center min-h-[44px] text-sm font-medium text-[var(--color-stone)] hover:text-ink underline underline-offset-4 whitespace-nowrap"
            >
              View leaderboard
            </Link>
          </div>

          <div className="rounded-card border border-rule bg-surface shadow-card grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-rule">
            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {visitor.totals.sentences_submitted}
              </div>
              <div className="mt-2 text-sm text-muted">
                Player sentences ({visitor.totals.public_sentences} public,{" "}
                {visitor.totals.review_or_hidden} in review)
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {visitor.totals.total_votes}
              </div>
              <div className="mt-2 text-sm text-muted">
                Listener verdicts from {visitor.totals.unique_voters} voters
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-[var(--color-clay)] num leading-none">
                {visitor.totals.confirmed_trips}
              </div>
              <div className="mt-2 text-sm text-muted">
                Confirmed voice trips
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {visitor.totals.daily_challenge_count}
              </div>
              <div className="mt-2 text-sm text-muted">
                Daily challenge entries
              </div>
            </div>
          </div>

          {visitor.wrong_reasons.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {visitor.wrong_reasons.map((item) => (
                <span
                  key={item.reason}
                  className="rounded-pill bg-[var(--color-gold-pale)] px-4 py-1.5 text-sm text-[var(--color-clay)] num"
                >
                  {item.reason}: {item.count}
                </span>
              ))}
            </div>
          )}

          {visitor.top_trips.length === 0 ? (
            <div className="rounded-card border border-rule bg-surface p-6 text-base text-muted">
              No confirmed player trips yet. Trips appear here once at least 3
              other listeners judge a sentence and more than half mark something
              wrong.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visitor.top_trips.map((trip, idx) => (
                <article
                  key={trip.clip_id}
                  className="rounded-card border border-rule bg-surface shadow-card p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-pill bg-[var(--color-gold-pale)] text-[var(--color-clay)] text-xs font-medium px-3 py-1">
                      Confirmed trip #{idx + 1}
                    </span>
                    <span className="text-xs text-muted num">
                      {LANGUAGE_LABELS[trip.language]}, {trip.wrong_count}/
                      {trip.total_judgements} wrong
                    </span>
                  </div>

                  <p className="text-lg leading-[1.5] text-ink break-words">
                    {trip.sentence_text}
                  </p>

                  <AudioPlayer
                    key={trip.clip_id}
                    label="Play trip clip"
                    src={trip.audio_url}
                  />

                  <div>
                    <a
                      href={`/api/clip?path=${encodeURIComponent(trip.audio_path)}&filename=${encodeURIComponent(`trip-${idx + 1}-${trip.language}.wav`)}`}
                      className="inline-flex items-center justify-center rounded-pill border border-rule bg-paper text-[var(--color-stone)] text-sm font-medium px-4 min-h-[40px] whitespace-nowrap transition-colors duration-150 hover:border-[var(--color-stone)] hover:bg-paper-2 active:translate-y-px"
                    >
                      Download .wav
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-card border border-rule bg-surface p-6 text-base text-muted">
          Run{" "}
          <code className="text-sm text-ink">
            supabase/trip_the_voice_migration.sql
          </code>{" "}
          to view separated Trip the Voice game metrics above CSV results.
        </section>
      )}

      {/* 2. CSV Pair Evaluation Results SECOND */}
      <ScrollReveal>
        <section className="pt-12 border-t border-rule space-y-8">
          <div>
            <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.12] tracking-[-0.02em] text-ink">
              CSV pair evaluation
            </h2>
            <p className="mt-2 text-base text-muted">
              Seeded benchmark pairs comparing v4 Pro and v4 Flash blind across
              Marathi, Hindi, Hinglish, and Marathi-English.
            </p>
          </div>

          <div className="rounded-card border border-rule bg-surface shadow-card grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-rule">
            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {totals.sentences_checked}
              </div>
              <div className="mt-2 text-sm text-muted">
                CSV sentences ({totals.saaras_flagged} flagged by Saaras)
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {totals.total_votes}
              </div>
              <div className="mt-2 text-sm text-muted">
                Pair votes from {totals.unique_listeners} listeners
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {totals.v4_pro_wins} / {totals.v4_flash_wins}
              </div>
              <div className="mt-2 text-sm text-muted">
                v4 Pro vs v4 Flash wins ({totals.no_difference} ties)
              </div>
            </div>

            <div className="p-6">
              <div className="font-display font-normal text-3xl text-ink num leading-none">
                {totals.confirmed_failures}
              </div>
              <div className="mt-2 text-sm text-muted">
                Confirmed clip failures
              </div>
            </div>
          </div>

          {/* Top Confirmed CSV Failures */}
          <div className="space-y-6">
            <div>
              <h3 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                Top confirmed CSV failures
              </h3>
              <p className="mt-2 text-base text-muted">
                Confirmed only when three or more listeners judged the clip and
                most marked it wrong. Saaras flags alone never count.
              </p>
            </div>

            {top_failures.length === 0 ? (
              <div className="rounded-card border border-rule bg-surface p-6 text-base text-muted">
                No confirmed CSV failures yet. Once three or more listeners
                judge a clip and most mark it wrong, up to five failures appear
                here with playable and downloadable audio.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {top_failures.map((item, idx) => (
                  <article
                    key={item.clip_id}
                    className="rounded-card border border-rule bg-surface shadow-card p-6 space-y-4 transition-colors duration-150 hover:border-[var(--color-stone)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-pill bg-[var(--color-clay-soft)] text-[var(--color-clay)] text-xs font-medium px-3 py-1">
                        Confirmed failure #{idx + 1}
                      </span>
                      <div className="flex items-center gap-3 text-xs text-muted num">
                        <span>{MODEL_LABELS[item.model]}</span>
                        <span>{LANGUAGE_LABELS[item.language]}</span>
                        <span>
                          {item.wrong_count}/{item.total_judgements} wrong
                        </span>
                      </div>
                    </div>

                    <p className="text-lg leading-[1.5] text-ink break-words">
                      {item.sentence_text}
                    </p>

                    <AudioPlayer
                      key={item.clip_id}
                      label="Play failure clip"
                      src={item.audio_url}
                    />

                    <div>
                      <a
                        href={`/api/clip?path=${encodeURIComponent(item.audio_path)}&filename=${encodeURIComponent(`failure-${idx + 1}-${item.language}-${item.model}.wav`)}`}
                        className="inline-flex items-center justify-center rounded-pill border border-rule bg-paper text-[var(--color-stone)] text-sm font-medium px-4 min-h-[40px] whitespace-nowrap transition-colors duration-150 hover:border-[var(--color-stone)] hover:bg-paper-2 active:translate-y-px"
                      >
                        Download .wav
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Language Breakdown */}
          <div className="space-y-4">
            <h3 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              CSV results by language
            </h3>

            <div className="rounded-card border border-rule bg-surface shadow-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm md:text-base">
                <thead>
                  <tr className="border-b border-rule text-xs text-muted">
                    <th className="py-3.5 px-5 font-medium whitespace-nowrap">
                      Language
                    </th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap">
                      Checked
                    </th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap">
                      Saaras flagged
                    </th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap">
                      Votes
                    </th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap">
                      v4 Pro wins
                    </th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap">
                      v4 Flash wins
                    </th>
                    <th className="py-3.5 px-5 font-medium whitespace-nowrap">
                      No diff
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {by_language.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 px-5 text-muted">
                        No CSV sentences seeded yet.
                      </td>
                    </tr>
                  ) : (
                    by_language.map((row) => (
                      <tr
                        key={row.language}
                        className="border-b border-rule last:border-b-0"
                      >
                        <td className="py-3.5 px-5 font-medium text-ink">
                          {LANGUAGE_LABELS[row.language]}
                        </td>
                        <td className="py-3.5 px-4 num">
                          {row.sentences_checked}
                        </td>
                        <td className="py-3.5 px-4 num">
                          {row.saaras_flagged_sentences}
                        </td>
                        <td className="py-3.5 px-4 num">{row.total_votes}</td>
                        <td className="py-3.5 px-4 num">{row.v4_pro_wins}</td>
                        <td className="py-3.5 px-4 num">{row.v4_flash_wins}</td>
                        <td className="py-3.5 px-5 num">{row.no_difference}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Limitations */}
      <ScrollReveal>
        <section className="pt-8 border-t border-rule">
          <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.25] text-ink">
            Limitations
          </h2>
          <p className="mt-2 text-base leading-[1.6] text-muted max-w-[65ch]">
            This tool finds and reproduces concrete TTS failures in Marathi,
            Hindi, Hinglish, and Marathi-English before release. It is not a
            scientific benchmark and draws no conclusions about languages human
            listeners have not checked. Because participation is anonymous
            without login, fake votes from cleared browser cookies or storage
            remain possible.
          </p>
        </section>
      </ScrollReveal>
    </div>
  );
}
