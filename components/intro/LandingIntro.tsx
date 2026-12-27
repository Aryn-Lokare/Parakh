"use client";

import { useEffect, useState } from "react";
import { IntroWordmark } from "@/components/intro/IntroWordmark";
import "@/components/intro/landing-intro.css";

interface LandingIntroProps {
  onComplete: () => void;
}

const DELAY_BEFORE_DISSOLVE_MS = 2850;
const DISSOLVE_DURATION_MS = 200;

export function LandingIntro({ onComplete }: LandingIntroProps) {
  const [dissolving, setDissolving] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const holdMs = prefersReduced ? 450 : DELAY_BEFORE_DISSOLVE_MS;

    const dissolveTimer = window.setTimeout(() => {
      setDissolving(true);
    }, holdMs);

    const completeTimer = window.setTimeout(() => {
      onComplete();
    }, holdMs + DISSOLVE_DURATION_MS);

    return () => {
      window.clearTimeout(dissolveTimer);
      window.clearTimeout(completeTimer);
    };
  }, [onComplete]);

  return (
    <div
      className="fixed inset-0 z-[400] flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[var(--color-arcade-paper)] px-5 transition-opacity ease-out"
      style={{
        opacity: dissolving ? 0 : 1,
        transitionDuration: `${DISSOLVE_DURATION_MS}ms`,
      }}
    >
      <IntroWordmark />

      <button
        type="button"
        onClick={onComplete}
        className="sr-only focus:not-sr-only focus:fixed focus:bottom-6 focus:right-6 focus:z-10 focus:rounded-pill focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip intro
      </button>
    </div>
  );
}
