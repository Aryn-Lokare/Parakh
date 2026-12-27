"use client";

import Link from "next/link";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-[760px] mx-auto px-5 md:px-8 py-20 md:py-28">
      <div className="rounded-card border border-rule bg-surface shadow-card p-8 md:p-10 text-center space-y-5">
        <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.08] tracking-[var(--tracking-display)] text-ink">
          Something slipped
        </h1>
        <p className="text-base text-muted max-w-[46ch] mx-auto">
          We hit an unexpected error loading this screen. Try again or return to
          the game.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-7 min-h-[44px] whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
          >
            Try again
          </button>
          <Link
            href="/play"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill border border-[var(--color-stone)] bg-surface hover:bg-paper text-[var(--color-stone)] text-sm md:text-base font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-150 active:translate-y-px"
          >
            Go to Play
          </Link>
        </div>
      </div>
    </div>
  );
}
