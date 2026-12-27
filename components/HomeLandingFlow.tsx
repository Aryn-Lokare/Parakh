"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Footer } from "@/components/Footer";
import { LandingIntro } from "@/components/intro/LandingIntro";

export function HomeLandingFlow({
  isOnboarded = false,
}: {
  isOnboarded?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"intro" | "landing">("intro");
  const handleCompleteIntro = useCallback(() => setStep("landing"), []);

  if (step === "intro") {
    return <LandingIntro onComplete={handleCompleteIntro} />;
  }

  return (
    <>
      <div className="w-full min-h-dvh onboarding-banner-mesh hero-grained flex flex-col border-b border-rule/60">
        {/* Shared transparent Navbar inside the same gradient & grain container */}
        <header className="relative z-10 w-full">
          <div className="max-w-[1120px] mx-auto h-16 px-5 md:px-8 flex items-center justify-center">
            <Link
              href="/"
              aria-label="parakh home"
              className="inline-flex items-center min-h-[44px] shrink-0 active:translate-y-px"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/parakh-logo.png"
                alt="parakh."
                width={730}
                height={324}
                className="h-7 md:h-8 w-auto object-contain"
              />
            </Link>
          </div>
        </header>

        {/* Hero Section sharing the exact same noisy gradient background */}
        <section className="relative z-10 flex-1 flex items-center px-5 md:px-8 py-16 md:py-24">
          <div className="w-full max-w-[740px] mx-auto text-center">
            <h1 className="font-display font-normal text-[length:var(--text-display)] leading-[1.04] tracking-[var(--tracking-display)] text-ink animate-fade-rise">
              Trip the voice.{" "}
              <span className="text-[var(--color-stone)]">
                Find where it slips
              </span>
            </h1>

            <p
              className="mt-6 mx-auto text-[length:var(--text-lead)] leading-[1.55] text-[var(--color-stone)] max-w-[46ch] animate-fade-rise"
              style={{ animationDelay: "90ms" }}
            >
              Write or speak a tricky sentence, and catch where the voice slips.
            </p>

            <div
              className="mt-10 flex items-center justify-center animate-fade-rise"
              style={{ animationDelay: "160ms" }}
            >
              <button
                type="button"
                onClick={() =>
                  router.push(isOnboarded ? "/play" : "/onboarding")
                }
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-9 min-h-[48px] whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
              >
                Start playing
              </button>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </>
  );
}
