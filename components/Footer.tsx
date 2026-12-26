import Link from "next/link";

/* Hallmark · dropped "/vote" in Footer · Report stays a footer link only ("For Sarvam & judges") */
export function Footer() {
  return (
    <footer className="border-t border-rule py-12">
      <div className="max-w-[1120px] mx-auto px-5 md:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <div className="text-2xl font-medium tracking-[-0.02em] text-ink leading-none">
            parakh<span className="text-accent">.</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Team Yzon, Trip the Voice across Hindi, Marathi, Hinglish, and
            Marathi-English.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm text-muted">
          <Link
            href="/report"
            className="whitespace-nowrap text-ink hover:underline underline-offset-4 transition-colors duration-150 active:translate-y-px"
          >
            For Sarvam &amp; judges
          </Link>
        </div>
      </div>
    </footer>
  );
}
