"use client";

import { useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { playBonusChime, playVoteTick } from "@/lib/sound-cues";
import {
  LANGUAGE_LABELS,
  type BlindBallot,
  type VisitorVerdict,
  type VotePreference,
  type WrongReasonKey,
} from "@/lib/types";

export interface VoteOutcomeStats {
  awardedShots?: number;
  shotsLeft?: number;
  totalVotes?: number;
  votesTowardNextShot?: number;
  crowdStats?: {
    total: number;
    wrong: number;
    authorNickname: string | null;
  };
}

interface VotingCardProps {
  ballot: BlindBallot;
  index: number;
  sessionId: string;
  onVoted?: (sentenceId: string, stats?: VoteOutcomeStats) => void;
  onReported?: (sentenceId: string, hidden: boolean) => void;
}

const WRONG_REASON_OPTIONS: { key: WrongReasonKey; label: string }[] = [
  { key: "number", label: "Number" },
  { key: "name", label: "Name" },
  { key: "pronunciation", label: "Pronunciation" },
  { key: "unfair", label: "Unfair sentence" },
];

export function VotingCard({
  ballot,
  index,
  sessionId,
  onVoted,
  onReported,
}: VotingCardProps) {
  const isSingle = ballot.ballotType === "single" || ballot.clipB === null;

  const [playedA, setPlayedA] = useState(false);
  const [playedB, setPlayedB] = useState(false);

  // Pair state
  const [preference, setPreference] = useState<VotePreference | null>(null);
  const [aWrong, setAWrong] = useState(false);
  const [bWrong, setBWrong] = useState(false);
  const [aWrongTone, setAWrongTone] = useState(false);
  const [bWrongTone, setBWrongTone] = useState(false);

  // Single visitor clip state
  const [verdict, setVerdict] = useState<VisitorVerdict | null>(null);
  const [wrongReason, setWrongReason] = useState<WrongReasonKey | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(
    Boolean(ballot.alreadyVoted),
  );
  const [crowdReveal, setCrowdReveal] = useState<{
    total: number;
    wrong: number;
    authorNickname: string | null;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reasonId =
    index === 0 ? "vote-reason" : `vote-reason-${ballot.sentenceId}`;

  const allPlayed = isSingle ? playedA : playedA && playedB;
  const hasSelection = isSingle ? verdict !== null : preference !== null;
  const canSubmit =
    !submittedSuccess && !reported && allPlayed && hasSelection && !submitting;

  const handleReport = async () => {
    if (!sessionId || reporting || reported) return;
    setReporting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sentence/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentenceId: ballot.sentenceId,
          sessionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error ?? "Could not report sentence.");
        return;
      }
      setReported(true);
      onReported?.(ballot.sentenceId, Boolean(data?.hidden));
    } catch {
      setErrorMsg("Network error while reporting sentence.");
    } finally {
      setReporting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !sessionId) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const payload = isSingle
        ? {
            ballotType: "single" as const,
            sentenceId: ballot.sentenceId,
            clipAId: ballot.clipA.id,
            verdict: verdict!,
            wrongReason: verdict === "wrong" ? wrongReason : null,
            reason,
            sessionId,
            playedBoth: playedA,
          }
        : {
            ballotType: "pair" as const,
            sentenceId: ballot.sentenceId,
            clipAId: ballot.clipA.id,
            clipBId: ballot.clipB!.id,
            preference: preference!,
            aWrong,
            bWrong,
            aWrongTone,
            bWrongTone,
            reason,
            sessionId,
            playedBoth: playedA && playedB,
          };

      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error ?? "Could not save your vote.");
        return;
      }

      setSubmittedSuccess(true);
      const awarded = Number(data?.awardedShots ?? 0);
      if (awarded > 0) {
        playBonusChime();
      } else {
        playVoteTick();
      }
      if (data?.crowdStats) {
        setCrowdReveal(data.crowdStats);
      }
      onVoted?.(ballot.sentenceId, {
        awardedShots: awarded,
        shotsLeft:
          typeof data?.shotsLeft === "number" ? data.shotsLeft : undefined,
        totalVotes:
          typeof data?.totalVotes === "number" ? data.totalVotes : undefined,
        votesTowardNextShot:
          typeof data?.votesTowardNextShot === "number"
            ? data.votesTowardNextShot
            : undefined,
        crowdStats: data?.crowdStats,
      });
    } catch {
      setErrorMsg("Network error while submitting vote.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isSingle) {
    return (
      <article className="h-full rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 flex flex-col">
        <form
          onSubmit={handleSubmit}
          className="flex-1 flex flex-col justify-between gap-6"
        >
          {/* 1. Visitor sentence */}
          <div className="rounded-[var(--radius-well)] bg-paper border border-rule p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
              <span className="text-xs font-medium text-muted">
                {LANGUAGE_LABELS[ballot.language]}
                {ballot.authorNickname && ballot.authorNickname !== "Player"
                  ? `, by ${ballot.authorNickname}`
                  : ""}
              </span>
              {submittedSuccess ? (
                <span className="rounded-pill bg-[var(--color-sage-pale)] px-3 py-1 text-xs font-medium text-[var(--color-olive)]">
                  Vote recorded
                </span>
              ) : reported ? (
                <span className="rounded-pill bg-[var(--color-clay-soft)] px-3 py-1 text-xs font-medium text-[var(--color-clay)]">
                  Reported
                </span>
              ) : (
                <button
                  type="button"
                  disabled={reporting}
                  onClick={handleReport}
                  className="text-xs text-muted hover:text-ink underline underline-offset-4 cursor-pointer disabled:opacity-50"
                >
                  {reporting ? "Reporting…" : "Report"}
                </button>
              )}
            </div>
            <p className="text-lg md:text-[21px] leading-[1.55] text-ink break-words">
              {ballot.text}
            </p>
          </div>

          {/* 2. Audio clip */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted">
              Listen to the full clip before judging
            </p>
            <AudioPlayer
              key={ballot.clipA.id}
              label="Play voice clip"
              src={ballot.clipA.url}
              hasFinished={playedA}
              onFinished={() => setPlayedA(true)}
            />
          </div>

          {/* 3. Progressive disclosure verdict panel */}
          <div className="pt-5 border-t border-rule space-y-5">
            <div>
              <p className="text-sm font-medium text-ink mb-3">
                Did the voice say it right?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    { key: "correct", label: "Said correctly" },
                    { key: "wrong", label: "Something is wrong" },
                  ] as const
                ).map((opt) => {
                  const selected = verdict === opt.key;
                  const disabled = submittedSuccess || reported || !playedA;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setVerdict(opt.key);
                        if (opt.key === "correct") setWrongReason(null);
                      }}
                      className={`rounded-pill px-4 min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed ${
                        selected
                          ? opt.key === "wrong"
                            ? "bg-[var(--color-clay)] text-[var(--color-on-stone)]"
                            : "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                          : "bg-paper border border-rule text-[var(--color-stone)] hover:bg-paper-2 cursor-pointer"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {verdict === "wrong" && (
              <div className="space-y-4 animate-fade-rise">
                <div>
                  <p className="text-sm font-medium text-ink mb-2.5">
                    What went wrong? (optional)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {WRONG_REASON_OPTIONS.map((opt) => {
                      const selected = wrongReason === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={submittedSuccess || reported}
                          onClick={() =>
                            setWrongReason(selected ? null : opt.key)
                          }
                          className={`rounded-pill px-4 min-h-[40px] text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                            selected
                              ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                              : "bg-paper border border-rule text-[var(--color-stone)] hover:bg-paper-2"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={reasonId}
                    className="block text-sm font-medium text-ink mb-2"
                  >
                    Add a note (optional)
                  </label>
                  <input
                    id={reasonId}
                    type="text"
                    maxLength={300}
                    disabled={submittedSuccess || reported}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Mispronounced a number, name, or tone"
                    className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-paper px-4 text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-focus disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="text-sm text-[var(--color-error)]" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <span className="text-xs text-muted">
              {reported
                ? "Sentence reported for review."
                : submittedSuccess && crowdReveal
                  ? crowdReveal.total > 0
                    ? `${crowdReveal.wrong} of ${crowdReveal.total} other listeners marked wrong${crowdReveal.authorNickname ? ` (by ${crowdReveal.authorNickname})` : ""}.`
                    : `Vote saved${crowdReveal.authorNickname ? ` on ${crowdReveal.authorNickname}'s clip` : ""}.`
                  : submittedSuccess
                    ? "Vote saved."
                    : !playedA
                      ? "Play the clip to the end to unlock voting."
                      : verdict === null
                        ? "Choose Said correctly or Something is wrong."
                        : "Ready to submit verdict."}
            </span>

            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full sm:w-auto inline-flex items-center justify-center rounded-pill px-6 min-h-[48px] text-base font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed ${
                submittedSuccess
                  ? "bg-[var(--color-sage-pale)] text-[var(--color-olive)]"
                  : "bg-accent text-accent-ink hover:bg-accent-hover cursor-pointer"
              }`}
            >
              {submittedSuccess
                ? "Vote saved"
                : submitting
                  ? "Saving…"
                  : "Submit vote"}
            </button>
          </div>
        </form>
      </article>
    );
  }

  return (
    <article className="h-full rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 flex flex-col">
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col justify-between gap-6"
      >
        {/* 1. Sentence */}
        <div className="rounded-[var(--radius-well)] bg-paper border border-rule p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-2.5">
            <span className="text-xs font-medium text-muted">
              Sentence ({LANGUAGE_LABELS[ballot.language]})
            </span>
            {submittedSuccess && (
              <span className="rounded-pill bg-[var(--color-sage-pale)] px-3 py-1 text-xs font-medium text-[var(--color-olive)]">
                Vote recorded
              </span>
            )}
          </div>
          <p className="text-lg md:text-[21px] leading-[1.55] text-ink break-words">
            {ballot.text}
          </p>
        </div>

        {/* 2. Audio clips */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-muted">
            Listen to both clips before voting
          </p>
          <div className="grid grid-cols-1 gap-3">
            <AudioPlayer
              key={ballot.clipA.id}
              label="Play Clip A"
              src={ballot.clipA.url}
              hasFinished={playedA}
              onFinished={() => setPlayedA(true)}
            />
            {ballot.clipB && (
              <AudioPlayer
                key={ballot.clipB.id}
                label="Play Clip B"
                src={ballot.clipB.url}
                hasFinished={playedB}
                onFinished={() => setPlayedB(true)}
              />
            )}
          </div>
        </div>

        {/* 3. Voting panel */}
        <div className="pt-5 border-t border-rule space-y-5">
          <div>
            <p className="text-sm font-medium text-ink mb-3">
              Which voice sounded more natural?
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { key: "a_better", label: "A is better" },
                  { key: "b_better", label: "B is better" },
                  { key: "no_difference", label: "No difference" },
                ] as const
              ).map((opt) => {
                const selected = preference === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={submittedSuccess || !allPlayed}
                    onClick={() => setPreference(opt.key)}
                    className={`rounded-pill px-4 min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-60 disabled:cursor-not-allowed ${
                      selected
                        ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                        : "bg-paper border border-rule text-[var(--color-stone)] hover:bg-paper-2 cursor-pointer"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-ink mb-2.5">
              Did either clip say something wrong?
            </p>
            <div className="flex flex-wrap gap-2.5">
              <label className="inline-flex items-center gap-2 rounded-pill bg-paper border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-sm text-ink cursor-pointer transition-colors duration-150">
                <input
                  type="checkbox"
                  disabled={submittedSuccess}
                  checked={aWrong}
                  onChange={(e) => setAWrong(e.target.checked)}
                  className="accent-accent w-4 h-4"
                />
                <span>Clip A says something wrong</span>
              </label>
              <label className="inline-flex items-center gap-2 rounded-pill bg-paper border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-sm text-ink cursor-pointer transition-colors duration-150">
                <input
                  type="checkbox"
                  disabled={submittedSuccess}
                  checked={bWrong}
                  onChange={(e) => setBWrong(e.target.checked)}
                  className="accent-accent w-4 h-4"
                />
                <span>Clip B says something wrong</span>
              </label>
            </div>
          </div>

          {ballot.category === "emotion" && (
            <div>
              <p className="text-sm font-medium text-ink mb-2.5">
                Did either clip sound flat in tone?
              </p>
              <div className="flex flex-wrap gap-2.5">
                <label className="inline-flex items-center gap-2 rounded-pill bg-paper border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-sm text-ink cursor-pointer transition-colors duration-150">
                  <input
                    type="checkbox"
                    disabled={submittedSuccess}
                    checked={aWrongTone}
                    onChange={(e) => setAWrongTone(e.target.checked)}
                    className="accent-accent w-4 h-4"
                  />
                  <span>Clip A: flat tone</span>
                </label>
                <label className="inline-flex items-center gap-2 rounded-pill bg-paper border border-rule hover:bg-paper-2 px-4 min-h-[44px] text-sm text-ink cursor-pointer transition-colors duration-150">
                  <input
                    type="checkbox"
                    disabled={submittedSuccess}
                    checked={bWrongTone}
                    onChange={(e) => setBWrongTone(e.target.checked)}
                    className="accent-accent w-4 h-4"
                  />
                  <span>Clip B: flat tone</span>
                </label>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor={reasonId}
              className="block text-sm font-medium text-ink mb-2"
            >
              Add your reason (optional)
            </label>
            {index === 0 ? (
              <input
                id="vote-reason"
                type="text"
                maxLength={300}
                disabled={submittedSuccess}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mispronounced 14:30 or skipped OTP"
                className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-paper px-4 text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-focus disabled:opacity-60 disabled:cursor-not-allowed"
              />
            ) : (
              <input
                id={reasonId}
                type="text"
                maxLength={300}
                disabled={submittedSuccess}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mispronounced 14:30 or skipped OTP"
                className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-paper px-4 text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-focus disabled:opacity-60 disabled:cursor-not-allowed"
              />
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="text-sm text-[var(--color-error)]" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <span className="text-xs text-muted">
            {submittedSuccess
              ? "Vote saved for this sentence."
              : !playedA || !playedB
                ? "Play both Clip A and Clip B to the end to unlock voting."
                : preference === null
                  ? "Select A is better, B is better, or No difference."
                  : "Ready to submit vote."}
          </span>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`w-full sm:w-auto inline-flex items-center justify-center rounded-pill px-6 min-h-[48px] text-base font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed ${
              submittedSuccess
                ? "bg-[var(--color-sage-pale)] text-[var(--color-olive)]"
                : "bg-accent text-accent-ink hover:bg-accent-hover cursor-pointer"
            }`}
          >
            {submittedSuccess
              ? "Vote saved"
              : submitting
                ? "Saving…"
                : "Submit vote"}
          </button>
        </div>
      </form>
    </article>
  );
}
