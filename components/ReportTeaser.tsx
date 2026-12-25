"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
        // Silently keep fallback copy when unconfigured
      });
    return () => {
      active = false;
    };
  }, []);

  const totals = report?.totals;

  return (
    <section className="py-12 border-t border-[#E8E2D9]">
      <div className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <p className="text-[13px] text-[#6B6B6B]">Live evaluation snapshot</p>
          <h2 className="mt-1 font-serif text-[26px] md:text-[32px] leading-[1.15] tracking-[-0.02em]">
            {totals
              ? `${totals.sentences_checked} sentences · ${totals.total_votes} blind votes · ${totals.confirmed_failures} confirmed failures`
              : "Confirmed failures with playable and downloadable clips"}
          </h2>
        </div>

        <Link
          href="/report"
          className="inline-flex items-center justify-center rounded-full border border-[#1A1A1E] bg-transparent text-[#1A1A1E] text-[16px] font-medium px-6 py-3.5 shrink-0 transition-colors duration-200 hover:bg-[#1A1A1E] hover:text-white"
        >
          View report
        </Link>
      </div>
    </section>
  );
}
