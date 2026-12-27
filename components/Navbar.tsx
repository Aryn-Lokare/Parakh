"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/* Hallmark · dropped "/report" in Navbar · Report stays in Footer ("For Sarvam & judges"); game menu shows after onboarding */
export function Navbar() {
  const pathname = usePathname();
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const syncState = () => {
      fetch("/api/play/state", { cache: "no-store" })
        .then(async (res) => {
          const json = await res.json();
          if (!active) return;
          if (res.ok && json?.player) {
            setOnboardingDone(Boolean(json.player.onboardingDone));
          }
        })
        .catch(() => {
          // Leave default state
        });
    };

    syncState();

    const handleComplete = () => setOnboardingDone(true);
    window.addEventListener("parakh:onboarding-complete", handleComplete);
    return () => {
      active = false;
      window.removeEventListener("parakh:onboarding-complete", handleComplete);
    };
  }, [pathname]);

  const isLanding = pathname === "/";
  const isOnboarding = pathname === "/onboarding";
  const isPlayActive = pathname === "/" || pathname === "/play";
  const showNavLinks = !isLanding && !isOnboarding && onboardingDone;

  if (isLanding) {
    return null;
  }

  const linkClass = (active: boolean) =>
    `inline-flex items-center min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px ${
      active
        ? "text-ink underline decoration-ink decoration-2 underline-offset-8"
        : "text-[var(--color-stone)] hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur-sm border-b border-rule/80">
      <div
        className={`max-w-[1120px] mx-auto h-16 px-5 md:px-8 flex items-center gap-4 ${
          showNavLinks ? "justify-between" : "justify-center"
        }`}
      >
        <Link
          href="/"
          aria-label="parakh home"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex items-center min-h-[44px] shrink-0 active:translate-y-px"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/parakh-logo.png"
            alt="parakh."
            width={730}
            height={324}
            className="h-7 md:h-8 w-auto object-contain"
          />
        </Link>

        {showNavLinks && (
          <>
            <nav
              aria-label="Primary navigation"
              className="hidden sm:flex items-center gap-7"
            >
              <Link href="/play" className={linkClass(isPlayActive)}>
                Play
              </Link>
              <Link href="/vote" className={linkClass(pathname === "/vote")}>
                Vote
              </Link>
              <Link
                href="/leaderboard"
                className={linkClass(pathname === "/leaderboard")}
              >
                Leaderboard
              </Link>
            </nav>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="sm:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-pill border border-rule bg-surface text-[var(--color-stone)] cursor-pointer transition-colors duration-150 hover:border-[var(--color-stone)] active:translate-y-px"
            >
              {mobileMenuOpen ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  className="w-5 h-5"
                >
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  className="w-5 h-5"
                >
                  <path d="M3.5 7h13M3.5 13h13" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </>
        )}
      </div>

      {showNavLinks && mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t border-rule bg-paper px-5 py-3 flex flex-col gap-1"
        >
          <Link
            href="/play"
            onClick={() => setMobileMenuOpen(false)}
            className={linkClass(isPlayActive)}
          >
            Play
          </Link>
          <Link
            href="/vote"
            onClick={() => setMobileMenuOpen(false)}
            className={linkClass(pathname === "/vote")}
          >
            Vote
          </Link>
          <Link
            href="/leaderboard"
            onClick={() => setMobileMenuOpen(false)}
            className={linkClass(pathname === "/leaderboard")}
          >
            Leaderboard
          </Link>
        </nav>
      )}
    </header>
  );
}
