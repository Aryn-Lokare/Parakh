"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import {
  LANGUAGE_LABELS,
  MODEL_LABELS,
  type ReportSummary,
} from "@/lib/types";

export default function ReportPage() {
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/report", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.status === 503 || data?.configured === false) {
          setConfigured(false);
          return;
        }
        if (!res.ok) {
          setErrorMsg(data?.error ?? "Unable to load report.");
          return;
        }
        setReport(data.report);
      })
      .catch(() => {
        if (active) setErrorMsg("Network error while loading report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 md:px-8 py-16 text-[16px] text-[#6B6B6B]">
        Loading evaluation report…
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 md:px-8 py-16">
        <div className="max-w-[640px] rounded-2xl border border-[#E8E2D9] p-6 space-y-3">
          <h1 className="font-serif text-[32px] leading-[1.15]">
            Report unavailable until Supabase is connected
          </h1>
          <p className="text-[16px] text-[#6B6B6B]">
            Run <code className="text-[13px]">supabase/schema.sql</code>, add
            your keys in <code className="text-[13px]">.env.local</code>, and
            seed clips with <code className="text-[13px]">npm run seed</code>.
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg || !report) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 md:px-8 py-16">
        <p className="text-[16px] text-[#FF5C1A]">
          {errorMsg ?? "Report could not be loaded."}
        </p>
      </div>
    );
  }

  const { totals, by_language, top_failures } = report;

  return (
    <div className="max-w-[1120px] mx-auto px-6 md:px-8 py-12 md:py-16 space-y-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-[13px] text-[#6B6B6B]">
            Evaluation report · Sarvam voice release check
          </p>
          <h1 className="mt-1 font-serif text-[36px] md:text-[48px] leading-[1.08] tracking-[-0.02em]">
            Blind voting &amp; reproducible failures
          </h1>
        </div>
        <Link
          href="/vote"
          className="inline-flex items-center justify-center rounded-full bg-[#FF5C1A] text-white text-[15px] font-medium px-6 py-3 shrink-0 transition-all duration-200 hover:bg-[#E64E12] hover:scale-[1.02]"
        >
          Cast more votes
        </Link>
      </div>

      {/* Totals (2-col grid max) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E8E2D9] p-6">
          <p className="text-[13px] text-[#6B6B6B]">Coverage &amp; participation</p>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div className="font-serif text-[32px] leading-none">
                {totals.sentences_checked}
              </div>
              <div className="mt-1 text-[13px] text-[#6B6B6B]">
                Sentences checked ({totals.saaras_flagged} Saaras flagged)
              </div>
            </div>
            <div>
              <div className="font-serif text-[32px] leading-none">
                {totals.total_votes}
              </div>
              <div className="mt-1 text-[13px] text-[#6B6B6B]">
                Votes from {totals.unique_listeners} listeners
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E2D9] p-6">
          <p className="text-[13px] text-[#6B6B6B]">
            v4 Pro vs v4 Flash (blind preference)
          </p>
          <div className="mt-3 grid grid-cols-3 gap-4">
            <div>
              <div className="font-serif text-[32px] leading-none">
                {totals.v4_pro_wins}
              </div>
              <div className="mt-1 text-[13px] text-[#6B6B6B]">v4 Pro wins</div>
            </div>
            <div>
              <div className="font-serif text-[32px] leading-none">
                {totals.v4_flash_wins}
              </div>
              <div className="mt-1 text-[13px] text-[#6B6B6B]">v4 Flash wins</div>
            </div>
            <div>
              <div className="font-serif text-[32px] leading-none">
                {totals.no_difference}
              </div>
              <div className="mt-1 text-[13px] text-[#6B6B6B]">No difference</div>
            </div>
          </div>
        </div>
      </section>

      {/* Top Confirmed Failures */}
      <section className="space-y-6">
        <div>
          <h2 className="font-serif text-[26px] md:text-[32px] leading-[1.15] tracking-[-0.02em]">
            Top confirmed failures
          </h2>
          <p className="mt-1 text-[15px] text-[#6B6B6B]">
            Confirmed only when 3+ listeners judged the clip and the majority
            marked it wrong. Saaras flags alone never count.
          </p>
        </div>

        {top_failures.length === 0 ? (
          <div className="rounded-2xl border border-[#E8E2D9] p-6 text-[16px] text-[#6B6B6B]">
            No confirmed failures yet. Once at least 3 listeners judge a clip
            and most mark it wrong, the top 5 reproducible failures will appear
            here with playable and downloadable audio.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {top_failures.map((item, idx) => (
              <div
                key={item.clip_id}
                className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-6 space-y-4 transition-colors duration-200 hover:border-[#1A1A1E]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#FF5C1A] text-white text-[13px] font-medium px-3 py-1">
                    Confirmed failure #{idx + 1}
                  </span>
                  <span className="text-[13px] text-[#6B6B6B]">
                    {MODEL_LABELS[item.model]} ·{" "}
                    {LANGUAGE_LABELS[item.language]} · {item.wrong_count}/
                    {item.total_judgements} wrong
                  </span>
                </div>

                <p className="text-[18px] leading-[1.5] text-[#1A1A1E] break-words">
                  {item.sentence_text}
                </p>

                <AudioPlayer
                  key={item.clip_id}
                  label="Play failure clip"
                  src={item.audio_url}
                />

                <div>
                  <a
                    href={`/api/clip?path=${encodeURIComponent(item.audio_path)}&filename=${encodeURIComponent(`failure-${idx + 1}-${item.language}-${item.model}.wav`)}`}
                    className="inline-flex items-center justify-center rounded-full border border-[#1A1A1E] bg-transparent text-[#1A1A1E] text-[14px] font-medium px-4 py-2 transition-colors duration-200 hover:bg-[#1A1A1E] hover:text-white"
                  >
                    Download .wav
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* By Language Breakdown */}
      <section className="space-y-4">
        <h2 className="font-serif text-[26px] md:text-[32px] leading-[1.15] tracking-[-0.02em]">
          Results by language
        </h2>

        <div className="rounded-2xl border border-[#E8E2D9] overflow-x-auto">
          <table className="w-full text-left border-collapse text-[15px]">
            <thead>
              <tr className="border-b border-[#E8E2D9] text-[13px] text-[#6B6B6B]">
                <th className="py-3.5 px-5 font-medium">Language</th>
                <th className="py-3.5 px-5 font-medium">Checked</th>
                <th className="py-3.5 px-5 font-medium">Saaras flagged</th>
                <th className="py-3.5 px-5 font-medium">Votes</th>
                <th className="py-3.5 px-5 font-medium">v4 Pro wins</th>
                <th className="py-3.5 px-5 font-medium">v4 Flash wins</th>
                <th className="py-3.5 px-5 font-medium">No diff</th>
              </tr>
            </thead>
            <tbody>
              {by_language.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-5 text-[#6B6B6B]">
                    No sentences seeded yet.
                  </td>
                </tr>
              ) : (
                by_language.map((row) => (
                  <tr
                    key={row.language}
                    className="border-b border-[#E8E2D9] last:border-b-0"
                  >
                    <td className="py-3.5 px-5 font-medium">
                      {LANGUAGE_LABELS[row.language]}
                    </td>
                    <td className="py-3.5 px-5">{row.sentences_checked}</td>
                    <td className="py-3.5 px-5">
                      {row.saaras_flagged_sentences}
                    </td>
                    <td className="py-3.5 px-5">{row.total_votes}</td>
                    <td className="py-3.5 px-5">{row.v4_pro_wins}</td>
                    <td className="py-3.5 px-5">{row.v4_flash_wins}</td>
                    <td className="py-3.5 px-5">{row.no_difference}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Limitations */}
      <section className="rounded-2xl border border-[#E8E2D9] p-6">
        <h2 className="font-serif text-[22px] leading-[1.2]">Limitations</h2>
        <p className="mt-2 text-[15px] leading-[1.6] text-[#6B6B6B]">
          This tool is built to find and reproduce concrete TTS failures in
          Marathi, Hindi, Hinglish, and Marathi-English before release—not to
          act as a scientific benchmark. It draws no conclusions about languages
          that human listeners have not checked.
        </p>
      </section>
    </div>
  );
}
