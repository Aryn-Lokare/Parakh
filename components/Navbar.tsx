"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/* Hallmark · dropped "/report" in Navbar · Report stays in Footer ("For Sarvam & judges"); game menu shows after onboarding */
export function Navbar() {
  const pathname = usePathname();
  const [onboardingDone, setOnboardingDone] = useState(false);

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

  const isPlayActive = pathname === "/" || pathname === "/play";

  const linkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px ${
      active
        ? "text-ink underline decoration-accent decoration-2 underline-offset-8"
        : "text-muted hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 h-16 bg-paper/95 backdrop-blur-sm border-b border-rule">
      <div className="max-w-[1120px] mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="parakh home"
          className="text-[22px] font-medium tracking-[-0.02em] text-ink whitespace-nowrap active:translate-y-px"
        >
          parakh<span className="text-accent">.</span>
        </Link>

        {onboardingDone && (
          <nav aria-label="Primary navigation" className="flex items-center gap-6">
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
        )}
      </div>
    </header>
  );
}
