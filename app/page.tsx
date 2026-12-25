import Link from "next/link";
import { ReportTeaser } from "@/components/ReportTeaser";

const STEPS = [
  {
    step: "01",
    title: "Run tricky sentences",
    body: "Curated Marathi, Hindi, Hinglish, and Marathi-English sentences are synthesized through two Sarvam voices server-side.",
  },
  {
    step: "02",
    title: "Saaras flags suspects",
    body: "Saaras transcribes each generated clip and flags mismatches so human listeners spend time where mistakes are likely.",
  },
  {
    step: "03",
    title: "Listeners judge blind",
    body: "Model names stay hidden until after voting. When 3+ listeners judge a clip and most mark it wrong, it enters the report.",
  },
];

export default function Home() {
  return (
    <div className="max-w-[1120px] mx-auto px-6 md:px-8">
      {/* Hero */}
      <section className="py-16 md:py-24">
        <div className="max-w-[760px]">
          <p
            className="text-[13px] text-[#6B6B6B] animate-fade-rise"
            style={{ animationDelay: "0ms" }}
          >
            Team Yzon · Sarvam Voice Evaluation
          </p>

          <h1
            className="mt-4 font-serif text-[38px] md:text-[56px] leading-[1.05] tracking-[-0.02em] text-[#1A1A1E] animate-fade-rise"
            style={{ animationDelay: "80ms" }}
          >
            We break Sarvam’s voice before users do.
          </h1>

          <p
            className="mt-6 text-[18px] leading-[1.5] text-[#6B6B6B] max-w-[600px] animate-fade-rise"
            style={{ animationDelay: "160ms" }}
          >
            Tricky sentences run through Sarvam’s voice models, checked by
            Saaras for possible slips, and judged blind by real listeners—so the
            voice team can reproduce and fix failures before release.
          </p>

          <div
            className="mt-8 flex flex-wrap items-center gap-4 animate-fade-rise"
            style={{ animationDelay: "240ms" }}
          >
            <Link
              href="/vote"
              className="inline-flex items-center justify-center rounded-full bg-[#FF5C1A] text-white text-[16px] font-medium px-6 py-3.5 transition-all duration-200 hover:bg-[#E64E12] hover:scale-[1.02]"
            >
              Start blind voting
            </Link>
            <Link
              href="/report"
              className="inline-flex items-center justify-center rounded-full border border-[#1A1A1E] bg-transparent text-[#1A1A1E] text-[16px] font-medium px-6 py-3.5 transition-colors duration-200 hover:bg-[#1A1A1E] hover:text-white"
            >
              View failure report
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-12 border-t border-[#E8E2D9]">
        <h2 className="font-serif text-[26px] md:text-[32px] leading-[1.15] tracking-[-0.02em]">
          How it works
        </h2>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-6 transition-colors duration-200 hover:border-[#1A1A1E]"
            >
              <span className="text-[13px] text-[#6B6B6B]">{item.step}</span>
              <h3 className="mt-2 font-serif text-[22px] leading-[1.2] text-[#1A1A1E]">
                {item.title}
              </h3>
              <p className="mt-2 text-[16px] leading-[1.6] text-[#6B6B6B]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Report teaser */}
      <ReportTeaser />
    </div>
  );
}
