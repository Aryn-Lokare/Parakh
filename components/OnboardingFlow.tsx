"use client";

import { useRouter } from "next/navigation";
import { OnboardingCard } from "@/components/OnboardingCard";

export function OnboardingFlow() {
  const router = useRouter();

  return (
    <OnboardingCard
      onCompleted={({ mode }) => {
        try {
          window.localStorage.setItem("parakh_onboarded", "1");
        } catch {
          // Ignore storage errors
        }
        router.replace(mode === "vote" ? "/vote" : "/play");
        router.refresh();
      }}
    />
  );
}
