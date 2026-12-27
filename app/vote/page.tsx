import Link from "next/link";
import { Suspense } from "react";
import { BlindVoteWorkbench } from "@/components/BlindVoteWorkbench";

/* Hallmark · dropped "/report" on "/vote" · Report link moved to Footer ("For Sarvam & judges") so player screens stay free of evaluation jargon */
async function VoteContent({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const params = await searchParams;
  return <BlindVoteWorkbench initialLanguage={params.lang} />;
}

export default function VotePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  return (
    <div className="max-w-[1040px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-[760px] mx-auto text-center">
        <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
          Vote on clips.{" "}
          <span className="text-muted">Listen before judging</span>
        </h1>
        <p className="mt-3 text-base text-muted">
          Play each clip to the end before deciding whether it sounded right.
        </p>
      </div>

      <div className="mt-10">
        <Suspense
          fallback={
            <div className="max-w-[760px] mx-auto rounded-card border border-rule bg-surface p-8 text-center text-base text-muted">
              Loading voice clips…
            </div>
          }
        >
          <VoteContent searchParams={searchParams} />
        </Suspense>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-6">
        <Link
          href="/"
          className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
        >
          Submit a tricky sentence
        </Link>
        <Link
          href="/leaderboard"
          className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
        >
          View leaderboard
        </Link>
      </div>
    </div>
  );
}
