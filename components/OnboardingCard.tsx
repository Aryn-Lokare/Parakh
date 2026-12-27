"use client";

import { useState } from "react";
import { validateNickname } from "@/lib/game-validation";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

interface OnboardingCardProps {
  initialNickname?: string;
  initialLanguages?: LanguageKey[];
  onCompleted: (result: {
    mode: "play" | "vote";
    nickname: string;
    languages: LanguageKey[];
  }) => void;
  onClose?: () => void;
}

export function OnboardingCard({
  initialNickname = "",
  initialLanguages = ["hindi", "hinglish"],
  onCompleted,
  onClose,
}: OnboardingCardProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [preferredLanguages, setPreferredLanguages] = useState<LanguageKey[]>(
    initialLanguages.length > 0 ? initialLanguages : ["hindi", "hinglish"],
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleLanguage = (key: LanguageKey) => {
    setPreferredLanguages((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleSave = async (mode: "play" | "vote") => {
    const trimmedNick = nickname.trim();
    let finalNick = trimmedNick;
    if (mode === "play" || trimmedNick.length > 0) {
      const nickCheck = validateNickname(nickname);
      if (!nickCheck.ok) {
        setErrorMsg(nickCheck.error);
        return;
      }
      finalNick = nickCheck.nickname;
    }
    if (preferredLanguages.length === 0) {
      setErrorMsg("Select at least one language you are comfortable with.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/play/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: finalNick,
          languages: preferredLanguages,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error ?? "Could not save your preferences.");
        return;
      }

      try {
        window.localStorage.setItem("parakh_onboarded", "1");
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event("parakh:onboarding-complete"));
      onCompleted({
        mode,
        nickname: data?.player?.nickname ?? trimmedNick,
        languages: preferredLanguages,
      });
    } catch {
      setErrorMsg("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-[560px] mx-auto rounded-card border border-rule bg-surface shadow-card overflow-hidden animate-fade-rise">
      {/* Top atmospheric warm watercolor header matching card layout */}
      <div className="onboarding-banner-mesh relative h-24 sm:h-28 px-5 flex items-center justify-center border-b border-rule/60">
        <div className="flex items-center gap-3.5" aria-hidden="true">
          <div className="w-11 h-11 rounded-[12px] bg-surface/75 backdrop-blur-sm border border-surface/80 flex items-center justify-center text-[var(--color-stone)]">
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="w-5 h-5"
            >
              <path
                d="M10 3a2.5 2.5 0 0 0-2.5 2.5v4a2.5 2.5 0 0 0 5 0v-4A2.5 2.5 0 0 0 10 3Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5 9.5a5 5 0 0 0 10 0M10 14.5V17"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <svg
            viewBox="0 0 24 8"
            fill="currentColor"
            className="w-6 h-2 text-[var(--color-stone)]/50"
          >
            <circle cx="4" cy="4" r="1.5" />
            <circle cx="12" cy="4" r="1.5" />
            <circle cx="20" cy="4" r="1.5" />
          </svg>

          <div className="w-11 h-11 rounded-[12px] bg-surface/75 backdrop-blur-sm border border-surface/80 flex items-center justify-center text-[var(--color-stone)]">
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="w-5 h-5"
            >
              <path
                d="M3 10h2m3-4v8m4-6v4m3-5v6m2-3h1"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="absolute right-3.5 top-3.5 inline-flex items-center justify-center w-9 h-9 rounded-pill text-[var(--color-stone)] hover:bg-surface/60 cursor-pointer transition-colors duration-150"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="w-4 h-4"
            >
              <path d="M4 4l8 8M12 4L4 12" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {/* Card Body */}
      <div className="p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
            Join Trip the Voice
          </h1>
          <p className="text-sm text-muted">
            Type or speak a sentence, then listen for slips
          </p>
        </div>

        {/* Structured inset detail well matching reference interior panel */}
        <div className="rounded-[var(--radius-well)] border border-rule bg-paper/70 p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink">Trip the Voice</p>
              <p className="text-xs text-muted">by parakh.</p>
            </div>
            <span className="rounded-[6px] border border-rule bg-surface px-2.5 py-1 text-xs text-[var(--color-stone)] num whitespace-nowrap">
              5 starter shots
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="onboarding-nickname"
                className="block text-xs font-medium text-ink"
              >
                Player nickname
              </label>
              <span className="text-xs text-muted">
                Optional to listen and vote
              </span>
            </div>
            <input
              id="onboarding-nickname"
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="2 to 20 characters (e.g. Aarav)"
              className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-surface px-3.5 text-sm text-ink placeholder:text-muted focus:outline-2 focus:outline-focus transition-colors duration-150"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-ink">How it works</p>
            <p className="text-sm leading-[1.55] text-[var(--color-stone)]">
              Write or speak up to 15 seconds, hear the voice read it unchanged,
              and earn 1 leaderboard point plus 3 bonus shots when 3 other
              listeners confirm a slip. Your sentence may be shown publicly, so
              omit personal details.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-ink">
              Comfortable languages
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Comfortable languages"
            >
              {LANGUAGES.map((lang) => {
                const selected = preferredLanguages.includes(lang.key);
                return (
                  <button
                    key={lang.key}
                    type="button"
                    onClick={() => toggleLanguage(lang.key)}
                    className={`rounded-[8px] px-3 min-h-[38px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px ${
                      selected
                        ? "bg-[var(--color-stone)] text-[var(--color-on-stone)] border border-[var(--color-stone)]"
                        : "bg-surface text-[var(--color-stone)] border border-rule hover:bg-paper-2"
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {errorMsg && (
          <p className="text-sm text-[var(--color-error)]" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("play")}
            className="w-full inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 min-h-[48px] whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50"
          >
            {saving ? "Saving…" : "Start playing"}
          </button>

          <div className="text-center">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("vote")}
              className="inline-flex items-center justify-center min-h-[40px] text-xs font-medium text-[var(--color-stone)] hover:text-ink underline underline-offset-4 cursor-pointer disabled:opacity-50"
            >
              Or just listen and vote
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
