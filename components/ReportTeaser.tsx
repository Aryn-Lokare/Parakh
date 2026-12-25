"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ScrollReveal } from "@/components/ScrollReveal";
import type { ReportSummary } from "@/lib/types";

export function ReportTeaser() {
  const [report, setReport] = useState<ReportSummary | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/report")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.report) {
          setReport(data.report);
        }
      })
      .catch(() => {
        // Keep memo scope metrics when unconfigured
      });
    return () => {
      active = false;
    };
  }, []);

  const totals = report?.totals;

  return (
    <section className="py-14 md:py-20">
      <ScrollReveal>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.1] tracking-[-0.02em] text-ink">
              Evaluation scope and live totals
            </h2>
            <p className="mt-3 text-[length:var(--text-lead)] text-muted max-w-[54ch]">
              Built from a 704-sentence test corpus (176 per language) to surface
              up to five reproducible failures for Sarvam’s release team.
            </p>
          </div>

          <Link
            href="/report"
            className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface text-ink text-sm md:text-base font-medium px-6 py-3 shrink-0 whitespace-nowrap transition-colors duration-150 hover:border-ink hover:bg-paper-2 active:translate-y-px"
          >
            View failure report
          </Link>
        </div>

        <div className="mt-12 border-y border-rule grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-rule">
          <div className="py-6 md:pr-6">
            <div className="font-display font-normal text-[length:var(--text-display-s)] text-ink num leading-none">
              {totals ? totals.sentences_checked : 704}
            </div>
            <div className="mt-2 text-sm text-muted">
              {totals ? "Sentences live in voting" : "Sentences in CSV corpus"}
            </div>
          </div>

          <div className="py-6 md:px-6">
            <div className="font-display font-normal text-[length:var(--text-display-s)] text-ink num leading-none">
              {totals ? totals.total_votes : "3+"}
            </div>
            <div className="mt-2 text-sm text-muted">
              {totals ? "Blind votes recorded" : "Votes needed per clip"}
            </div>
          </div>

          <div className="py-6 md:px-6">
            <div className="font-display font-normal text-[length:var(--text-display-s)] text-ink num leading-none">
              {totals ? totals.unique_listeners : 4}
            </div>
            <div className="mt-2 text-sm text-muted">
              {totals ? "Listeners participated" : "Languages evaluated"}
            </div>
          </div>

          <div className="py-6 md:pl-6">
            <div className="font-display font-normal text-[length:var(--text-display-s)] text-ink num leading-none">
              {totals ? totals.confirmed_failures : 5}
            </div>
            <div className="mt-2 text-sm text-muted">
              {totals ? "Confirmed failures found" : "Top failures in report"}
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
