import Link from "next/link";
import { HeroWave } from "@/components/HeroWave";
import { ReportTeaser } from "@/components/ReportTeaser";
import { ScrollReveal } from "@/components/ScrollReveal";

const PRODUCT_FLOW = [
  {
    title: "Synthesize two voices",
    detail:
      "Each tricky sentence generates v4 Pro and v4 Flash audio clips on the server with API keys kept private.",
  },
  {
    title: "Flag slips with Saaras",
    detail:
      "Saaras transcribes every clip and flags mismatches so listeners review likely failures first.",
  },
  {
    title: "Confirm failures blind",
    detail:
      "Listeners judge Clip A and Clip B with model names hidden. Three or more votes with most wrong confirm a failure.",
  },
];

const SCOPE_BOUNDARIES = [
  {
    label: "Built for Sarvam’s voice team",
    detail:
      "Designed to find and reproduce concrete pronunciation, number, date, and code-mix failures before release.",
  },
  {
    label: "Exact text, zero translation",
    detail:
      "Every sentence appears verbatim as written so listeners judge what was actually fed into the model.",
  },
  {
    label: "Four languages only",
    detail:
      "Evaluates Marathi, Hindi, Hinglish, and Marathi-English. Draws no conclusions about unchecked languages.",
  },
  {
    label: "Not an automatic judge",
    detail:
      "Saaras flags never count on their own. Only human blind votes confirm a failure for the final report.",
  },
];

export default function Home() {
  return (
    <div>
      {/* 1. Hero (Centered headline, 1-line subhead, and primary actions) */}
      <section className="max-w-[1120px] mx-auto px-5 md:px-8 py-20 md:py-28">
        <div className="max-w-[820px] mx-auto text-center">
          <h1 className="font-display font-normal text-[length:var(--text-display)] leading-[1.03] tracking-[var(--tracking-display)] text-ink animate-fade-rise">
            Listen.{" "}
            <span className="text-muted">Find where Sarvam’s voice slips</span>
          </h1>

          <p
            className="mt-5 mx-auto text-[length:var(--text-lead)] leading-[1.5] text-muted max-w-[50ch] animate-fade-rise"
            style={{ animationDelay: "80ms" }}
          >
            Tricky Indic sentences checked by Saaras and judged blind before
            release.
          </p>

          <div
            className="mt-8 flex flex-wrap items-center justify-center gap-3 animate-fade-rise"
            style={{ animationDelay: "140ms" }}
          >
            <Link
              href="/vote"
              className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-7 py-3.5 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
            >
              Start blind voting
            </Link>
            <Link
              href="/report"
              className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface text-ink text-base font-medium px-6 py-3.5 whitespace-nowrap transition-colors duration-150 hover:border-ink hover:bg-paper-2 active:translate-y-px"
            >
              View failure report
            </Link>
          </div>
        </div>
      </section>

      {/* Acoustic wave transition */}
      <HeroWave />

      {/* 2. Evaluation scope + live database snapshot */}
      <div className="max-w-[1120px] mx-auto px-5 md:px-8">
        <ReportTeaser />
      </div>

      {/* 3. Product flow (Steps composition using semantic <ol>) */}
      <section className="max-w-[1120px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-rule">
        <ScrollReveal>
          <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.1] tracking-[-0.02em] text-ink max-w-[24ch]">
            How a clip becomes a confirmed failure
          </h2>
        </ScrollReveal>

        <ol className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8 list-none p-0 m-0">
          {PRODUCT_FLOW.map((step, idx) => (
            <li key={step.title} className="pt-5 border-t border-rule">
              <ScrollReveal delayIndex={idx}>
                <span className="text-sm text-muted num">Step {idx + 1}</span>
                <h3 className="mt-2 font-display font-normal text-[length:var(--text-title)] leading-[1.25] text-ink">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-base leading-[1.6] text-muted">
                  {step.detail}
                </p>
              </ScrollReveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. What it is and what it is not (Rows composition from Memo) */}
      <section className="max-w-[1120px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-rule">
        <ScrollReveal>
          <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.1] tracking-[-0.02em] text-ink max-w-[24ch]">
            Built for Sarvam’s voice team, scoped on purpose
          </h2>
        </ScrollReveal>

        <div className="mt-12 border-t border-rule">
          {SCOPE_BOUNDARIES.map((row, idx) => (
            <ScrollReveal
              key={row.label}
              delayIndex={idx}
              className="py-7 border-b border-rule grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
            >
              <h3 className="md:col-span-5 font-display font-normal text-[length:var(--text-title)] leading-[1.25] text-ink">
                {row.label}
              </h3>
              <p className="md:col-span-7 text-base leading-[1.6] text-muted">
                {row.detail}
              </p>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* 5. Closing Band (paper-2 shift edge-to-edge) */}
      <section className="bg-paper-2 py-16 md:py-24 mt-8">
        <ScrollReveal className="max-w-[1120px] mx-auto px-5 md:px-8 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-[56ch]">
            <h2 className="font-display font-normal text-[length:var(--text-section)] leading-[1.1] tracking-[-0.02em] text-ink">
              Help surface the top five failures
            </h2>
            <p className="mt-3 text-[length:var(--text-lead)] text-muted">
              Judge two clips blind or inspect confirmed failures with
              downloadable WAV audio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/vote"
              className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-7 py-3.5 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
            >
              Start blind voting
            </Link>
            <Link
              href="/report"
              className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface text-ink text-base font-medium px-6 py-3.5 whitespace-nowrap transition-colors duration-150 hover:border-ink active:translate-y-px"
            >
              View failure report
            </Link>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
