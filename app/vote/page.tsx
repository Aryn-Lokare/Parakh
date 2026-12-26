import Link from "next/link";
import { Suspense } from "react";
import { BlindVoteWorkbench } from "@/components/BlindVoteWorkbench";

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
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-[760px]">
        <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
          Blind voting.{" "}
          <span className="text-muted">Judge clips after listening</span>
        </h1>
        <p className="mt-3 text-base text-muted">
          Player sentences appear first, followed by blind clip pairs. Model
          names stay hidden and every clip must finish playing.
        </p>
      </div>

      <div className="mt-10">
        <Suspense
          fallback={
            <div className="rounded-card border border-rule bg-surface p-8 text-base text-muted">
              Loading blind voting queue…
            </div>
          }
        >
          <VoteContent searchParams={searchParams} />
        </Suspense>
      </div>

      <div className="mt-8">
        <Link
          href="/report"
          className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
        >
          View failure report
        </Link>
      </div>
    </div>
  );
}
