"use client";

import Link from "next/link";

/* Hallmark · component: footer · genre: editorial · theme: Oura warm-paper · layout: two-column top index + oversized bottom-left wordmark and bottom-right back-to-top/credit */
export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const linkClass =
    "inline-flex items-center min-h-[34px] text-sm text-muted hover:text-ink transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)]";

  return (
    <footer className="bg-surface text-ink border-t border-rule pt-14 pb-10 md:pt-20 md:pb-12">
      <div className="max-w-[1120px] mx-auto px-5 md:px-8">
        {/* Top row: two compact index columns on the left, matching reference */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-10 sm:gap-20">
          <div className="space-y-3">
            <h2 className="text-sm font-medium text-ink">Sitemap</h2>
            <ul className="space-y-1">
              <li>
                <Link href="/" className={linkClass}>
                  Home
                </Link>
              </li>
              <li>
                <Link href="/play" className={linkClass}>
                  Play
                </Link>
              </li>
              <li>
                <Link href="/vote" className={linkClass}>
                  Vote
                </Link>
              </li>
              <li>
                <Link href="/leaderboard" className={linkClass}>
                  Leaderboard
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-ink">Evaluation</h2>
            <ul className="space-y-1">
              <li>
                <Link href="/report" className={linkClass}>
                  For Sarvam &amp; judges
                </Link>
              </li>
              <li>
                <Link href="/review" className={linkClass}>
                  Review queue
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom row: oversized parakh mark on left, Back to top & credit on right */}
        <div className="mt-20 sm:mt-28 md:mt-36 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <Link
            href="/"
            aria-label="parakh home"
            className="inline-flex items-end w-fit active:translate-y-px"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/parakh-logo.png"
              alt="parakh."
              width={730}
              height={324}
              className="w-[220px] sm:w-[320px] md:w-[400px] h-auto object-contain"
            />
          </Link>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-8 sm:gap-14 pb-1">
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-ink hover:text-[var(--color-stone)] cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
            >
              <span>Back to top</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                className="w-3.5 h-3.5"
              >
                <path
                  d="M8 13V3m0 0L4 7m4-4l4 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <p className="text-sm text-[var(--color-stone)]">
              Team Yzon, Parakh 2026
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
