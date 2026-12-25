import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-rule py-12">
      <div className="max-w-[1120px] mx-auto px-5 md:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <div className="text-2xl font-medium tracking-[-0.02em] text-ink leading-none">
            parakh<span className="text-accent">.</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Team Yzon, built for Sarvam’s voice team to reproduce failures before release.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm text-muted">
          <Link
            href="/vote"
            className="whitespace-nowrap hover:text-ink transition-colors duration-150 active:translate-y-px"
          >
            Blind voting
          </Link>
          <Link
            href="/report"
            className="whitespace-nowrap hover:text-ink transition-colors duration-150 active:translate-y-px"
          >
            Failure report
          </Link>
        </div>
      </div>
    </footer>
  );
}
