"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navbar() {
  const pathname = usePathname();

  const linkClass = (href: string) =>
    `text-sm font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px ${
      pathname === href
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

        <nav aria-label="Primary navigation" className="flex items-center gap-6">
          <Link href="/play" className={linkClass("/play")}>
            Play
          </Link>
          <Link href="/vote" className={linkClass("/vote")}>
            Vote
          </Link>
          <Link href="/leaderboard" className={linkClass("/leaderboard")}>
            Leaderboard
          </Link>
          <Link href="/report" className={linkClass("/report")}>
            Report
          </Link>
        </nav>
      </div>
    </header>
  );
}
