"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

export function HomeLandingFlow() {
  const router = useRouter();
  const [step, setStep] = useState<"landing" | "onboarding">("landing");

  const [nickname, setNickname] = useState("");
  const [preferredLanguages, setPreferredLanguages] = useState<LanguageKey[]>([
    "hindi",
    "hinglish",
  ]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleLanguage = (key: LanguageKey) => {
    setPreferredLanguages((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleCompleteOnboarding = async (mode: "play" | "vote") => {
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
          nickname: nickname.trim(),
          languages: preferredLanguages,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error ?? "Could not save your preferences.");
        return;
      }

      window.dispatchEvent(new Event("parakh:onboarding-complete"));
      router.push(mode === "vote" ? "/vote" : "/play");
    } catch {
      setErrorMsg("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (step === "landing") {
    return (
      <section className="max-w-[1120px] mx-auto px-5 md:px-8 py-20 md:py-28">
        <div className="max-w-[780px] mx-auto text-center">
          <h1 className="font-display font-normal text-[length:var(--text-display)] leading-[1.03] tracking-[var(--tracking-display)] text-ink animate-fade-rise">
            Trip the voice.{" "}
            <span className="text-muted">Find where it slips</span>
          </h1>

          <p
            className="mt-5 mx-auto text-[length:var(--text-lead)] leading-[1.5] text-muted max-w-[52ch] animate-fade-rise"
            style={{ animationDelay: "80ms" }}
          >
            Write or speak a tricky sentence, and catch where the voice slips.
          </p>

          <div
            className="mt-8 flex items-center justify-center animate-fade-rise"
            style={{ animationDelay: "140ms" }}
          >
            <button
              type="button"
              onClick={() => setStep("onboarding")}
              className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-8 py-3.5 whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px"
            >
              Start playing
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-[680px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-6">
        <div>
          <h1 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
            Quick setup before you play
          </h1>
          <p className="mt-2 text-base text-muted">
            Pick a nickname and the languages you know best.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="home-onboarding-nickname"
            className="block text-sm font-medium text-ink"
          >
            Nickname (2 to 20 characters)
          </label>
          <input
            id="home-onboarding-nickname"
            type="text"
            maxLength={20}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="e.g. Aarav or VoiceHunter"
            className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-surface px-4 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-focus"
          />
        </div>

        <div>
          <p className="text-sm font-medium text-ink mb-2.5">
            Which languages are you comfortable with?
          </p>
          <div className="flex flex-wrap gap-2.5">
            {LANGUAGES.map((lang) => {
              const selected = preferredLanguages.includes(lang.key);
              return (
                <button
                  key={lang.key}
                  type="button"
                  onClick={() => toggleLanguage(lang.key)}
                  className={`rounded-pill px-5 py-2 text-sm font-normal whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    selected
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

        <div className="rounded-[var(--radius-well)] bg-paper-2 p-4 space-y-1 text-xs text-muted">
          <p className="text-ink font-medium">
            Your sentence may be shown publicly. Do not include personal details.
          </p>
          <p>
            No login required. Clearing browser cookies starts a new session.
          </p>
        </div>

        {errorMsg && (
          <p className="text-sm text-accent" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleCompleteOnboarding("play")}
            className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 py-3 whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Continue to Play"}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleCompleteOnboarding("vote")}
            className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-ink hover:bg-paper-2 text-ink text-base font-medium px-6 py-3 whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50"
          >
            Just listen and vote
          </button>
        </div>
      </div>
    </section>
  );
}
