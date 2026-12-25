"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navbar() {
  const pathname = usePathname();

  const linkClass = (href: string) =>
    `text-[15px] font-medium transition-colors duration-200 ${
      pathname === href
        ? "text-[#1A1A1E] underline decoration-[#FF5C1A] decoration-2 underline-offset-8"
        : "text-[#6B6B6B] hover:text-[#1A1A1E]"
    }`;

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#FAF7F2]/95 backdrop-blur-sm border-b border-[#E8E2D9]">
      <div className="max-w-[1120px] mx-auto h-full px-6 md:px-8 flex items-center justify-between">
        <Link
          href="/"
          className="text-[24px] font-medium tracking-[-0.005em] text-[#1A1A1E]"
        >
          Parakh<span className="text-[#FF5C1A]">.</span>
        </Link>

        <nav className="flex items-center gap-6">
          <Link href="/vote" className={linkClass("/vote")}>
            Vote
          </Link>
          <Link href="/report" className={linkClass("/report")}>
            Report
          </Link>
          {pathname !== "/vote" && (
            <Link
              href="/vote"
              className="hidden sm:inline-flex items-center justify-center rounded-full bg-[#FF5C1A] text-white text-[14px] font-medium px-5 py-2 transition-all duration-200 hover:bg-[#E64E12] hover:scale-[1.02]"
            >
              Start voting
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
