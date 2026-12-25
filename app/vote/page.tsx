"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import {
  LANGUAGES,
  type BlindBallot,
  type LanguageKey,
  type VotePreference,
} from "@/lib/types";

const SESSION_KEY = "parakh_voter_session";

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

async function fetchNextBallotRequest(
  lang: LanguageKey,
  sid: string,
): Promise<{
  configured: boolean;
  ballot: BlindBallot | null;
  errorMsg: string | null;
}> {
  try {
    const res = await fetch(
      `/api/vote/next?language=${encodeURIComponent(lang)}&sessionId=${encodeURIComponent(sid)}`,
      { cache: "no-store" },
    );
    const data = await res.json();

    if (res.status === 503 || data?.configured === false) {
      return { configured: false, ballot: null, errorMsg: null };
    }
    if (!res.ok) {
      return {
        configured: true,
        ballot: null,
        errorMsg: data?.error ?? "Unable to load next sentence.",
      };
    }
    return {
      configured: true,
      ballot: data.ballot ?? null,
      errorMsg: null,
    };
  } catch {
    return {
      configured: true,
      ballot: null,
      errorMsg: "Network error while loading next sentence.",
    };
  }
}

export default function VotePage() {
  const [language, setLanguage] = useState<LanguageKey>("hindi");
  const [ballot, setBallot] = useState<BlindBallot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [configured, setConfigured] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playedA, setPlayedA] = useState(false);
  const [playedB, setPlayedB] = useState(false);
  const [preference, setPreference] = useState<VotePreference | null>(null);
  const [aWrong, setAWrong] = useState(false);
  const [bWrong, setBWrong] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const resetBallotForm = useCallback(() => {
    setPlayedA(false);
    setPlayedB(false);
    setPreference(null);
    setAWrong(false);
    setBWrong(false);
    setReason("");
    setSubmittedSuccess(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const sid = getOrCreateSessionId();
    fetchNextBallotRequest(language, sid).then((res) => {
      if (cancelled) return;
      setConfigured(res.configured);
      setBallot(res.ballot);
      setErrorMsg(res.errorMsg);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const handleLanguageChange = (nextLang: LanguageKey) => {
    if (nextLang === language) return;
    setLoading(true);
    setErrorMsg(null);
    resetBallotForm();
    setLanguage(nextLang);
  };

  const canSubmit =
    Boolean(ballot) &&
    playedA &&
    playedB &&
    preference !== null &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ballot || !canSubmit || !preference) return;

    const sid = getOrCreateSessionId();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentenceId: ballot.sentenceId,
          clipAId: ballot.clipA.id,
          clipBId: ballot.clipB.id,
          preference,
          aWrong,
          bWrong,
          reason,
          sessionId: sid,
          playedBoth: playedA && playedB,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error ?? "Could not save your vote.");
        setSubmitting(false);
        return;
      }

      setSubmittedSuccess(true);
      setToastMsg("Vote recorded — loading next sentence");
      setTimeout(() => {
        setToastMsg(null);
        setLoading(true);
        resetBallotForm();
        fetchNextBallotRequest(language, sid).then((next) => {
          setConfigured(next.configured);
          setBallot(next.ballot);
          setErrorMsg(next.errorMsg);
          setLoading(false);
        });
      }, 650);
    } catch {
      setErrorMsg("Network error while submitting vote.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto px-6 md:px-8 py-12 md:py-16">
      {/* Header + Language Picker */}
      <div className="max-w-[640px] mx-auto">
        <p className="text-[13px] text-[#6B6B6B]">Blind evaluation</p>
        <h1 className="mt-1 font-serif text-[32px] md:text-[42px] leading-[1.1] tracking-[-0.02em]">
          Listen to both clips and judge blind
        </h1>
        <p className="mt-2 text-[16px] leading-[1.6] text-[#6B6B6B]">
          Pick a language you understand. Model names stay hidden until after
          voting, and both clips must finish playing before you submit.
        </p>

        {/* Language Pills */}
        <div
          className="mt-6 flex flex-wrap gap-2"
          role="group"
          aria-label="Select language"
        >
          {LANGUAGES.map((lang) => {
            const active = language === lang.key;
            return (
              <button
                key={lang.key}
                type="button"
                onClick={() => handleLanguageChange(lang.key)}
                className={`rounded-full px-4 py-2 text-[14px] font-medium cursor-pointer transition-all duration-200 ${
                  active
                    ? "bg-[#FF5C1A] text-white"
                    : "border border-[#E8E2D9] bg-[#FAF7F2] text-[#1A1A1E] hover:border-[#1A1A1E]"
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>

        {/* Main Voting Card */}
        <div className="mt-8 rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-6">
          {!configured ? (
            <div className="space-y-4">
              <h2 className="font-serif text-[24px] leading-[1.2]">
                Connect Supabase to start voting
              </h2>
              <p className="text-[16px] leading-[1.6] text-[#6B6B6B]">
                The voting queue needs your Supabase database and generated audio
                clips. Finish setup in three steps:
              </p>
              <ol className="list-decimal pl-5 space-y-2 text-[15px] text-[#1A1A1E]">
                <li>
                  Run <code className="text-[13px]">supabase/schema.sql</code> in
                  your Supabase SQL Editor.
                </li>
                <li>
                  Copy <code className="text-[13px]">.env.example</code> to{" "}
                  <code className="text-[13px]">.env.local</code> with your
                  Supabase and Sarvam keys.
                </li>
                <li>
                  Seed your first clips with{" "}
                  <code className="text-[13px]">npm run seed -- --limit=5</code>
                  .
                </li>
              </ol>
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-[15px] text-[#6B6B6B]">
              Loading next blind sentence…
            </div>
          ) : !ballot ? (
            <div className="py-8 space-y-4">
              <h2 className="font-serif text-[26px] leading-[1.2]">
                No unvoted sentences left in{" "}
                {LANGUAGES.find((l) => l.key === language)?.label}
              </h2>
              <p className="text-[16px] leading-[1.6] text-[#6B6B6B]">
                You’ve judged everything currently queued for this language. Try
                another language above or check the failure report.
              </p>
              <Link
                href="/report"
                className="inline-flex items-center justify-center rounded-full bg-[#FF5C1A] text-white text-[15px] font-medium px-6 py-3 transition-all duration-200 hover:bg-[#E64E12]"
              >
                Open report
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Top meta */}
              <div className="flex items-center justify-between text-[13px] text-[#6B6B6B]">
                <span>
                  {LANGUAGES.find((l) => l.key === ballot.language)?.label} ·
                  Shown exactly as typed
                </span>
                <span>{ballot.remainingCount} left for you</span>
              </div>

              {/* Exact Sentence */}
              <div className="rounded-xl border border-[#E8E2D9] bg-white p-5">
                <p className="text-[13px] text-[#6B6B6B] mb-2">Your sentence</p>
                <p className="text-[20px] leading-[1.5] text-[#1A1A1E] break-words">
                  {ballot.text}
                </p>
              </div>

              {/* Blind Audio Players */}
              <div className="space-y-3">
                <p className="text-[13px] text-[#6B6B6B]">
                  Generated voices (model names hidden)
                </p>
                <AudioPlayer
                  key={ballot.clipA.id}
                  label="Play Clip A"
                  src={ballot.clipA.url}
                  hasFinished={playedA}
                  onFinished={() => setPlayedA(true)}
                />
                <AudioPlayer
                  key={ballot.clipB.id}
                  label="Play Clip B"
                  src={ballot.clipB.url}
                  hasFinished={playedB}
                  onFinished={() => setPlayedB(true)}
                />
              </div>

              {/* Voting Panel */}
              <div className="space-y-4 pt-2 border-t border-[#E8E2D9]">
                <div>
                  <p className="text-[14px] font-medium text-[#1A1A1E] mb-2">
                    Which clip sounded better?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                          onClick={() => setPreference(opt.key)}
                          className={`rounded-full px-4 py-2.5 text-[14px] font-medium cursor-pointer transition-colors duration-200 ${
                            selected
                              ? "bg-[#1A1A1E] text-white"
                              : "border border-[#E8E2D9] bg-white text-[#1A1A1E] hover:border-[#1A1A1E]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wrong clip flags */}
                <div>
                  <p className="text-[14px] font-medium text-[#1A1A1E] mb-2">
                    Did either clip say something wrong? (optional)
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-2 rounded-full border border-[#E8E2D9] bg-white px-4 py-2 text-[14px] cursor-pointer hover:border-[#1A1A1E]">
                      <input
                        type="checkbox"
                        checked={aWrong}
                        onChange={(e) => setAWrong(e.target.checked)}
                        className="accent-[#FF5C1A] w-4 h-4"
                      />
                      <span>Clip A says something wrong</span>
                    </label>
                    <label className="inline-flex items-center gap-2 rounded-full border border-[#E8E2D9] bg-white px-4 py-2 text-[14px] cursor-pointer hover:border-[#1A1A1E]">
                      <input
                        type="checkbox"
                        checked={bWrong}
                        onChange={(e) => setBWrong(e.target.checked)}
                        className="accent-[#FF5C1A] w-4 h-4"
                      />
                      <span>Clip B says something wrong</span>
                    </label>
                  </div>
                </div>

                {/* Optional reason (from sd.tldr) */}
                <div>
                  <label
                    htmlFor="vote-reason"
                    className="block text-[14px] font-medium text-[#1A1A1E] mb-2"
                  >
                    Add your reason (optional)
                  </label>
                  <input
                    id="vote-reason"
                    type="text"
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Mispronounced 14:30 or skipped OTP"
                    className="w-full rounded-xl border border-[#E8E2D9] bg-white px-4 py-2.5 text-[15px] text-[#1A1A1E] placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#1A1A1E]"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-[14px] text-[#FF5C1A]">{errorMsg}</p>
              )}

              {/* Submit */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[13px] text-[#6B6B6B]">
                  {!playedA || !playedB
                    ? "Play both Clip A and Clip B to the end to unlock voting."
                    : preference === null
                      ? "Choose A better, B better, or No difference."
                      : "Ready to submit blind vote."}
                </span>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`inline-flex items-center justify-center rounded-full px-6 py-3.5 text-[16px] font-medium transition-all duration-200 ${
                    submittedSuccess
                      ? "bg-[#1A1A1E] text-white"
                      : canSubmit
                        ? "bg-[#FF5C1A] text-white cursor-pointer hover:bg-[#E64E12] hover:scale-[1.02]"
                        : "bg-[#E8E2D9] text-[#6B6B6B] cursor-not-allowed"
                  }`}
                >
                  {submittedSuccess
                    ? "✓ Vote saved"
                    : submitting
                      ? "Saving…"
                      : "Submit vote"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 2s Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#1A1A1E] text-white text-[14px] font-medium px-5 py-2.5 animate-toast"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
