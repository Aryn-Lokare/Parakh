import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingFlow } from "@/components/OnboardingFlow";
import {
  checkPlayerOnboarded,
  PLAYER_COOKIE_NAME,
  PLAYER_ONBOARDED_COOKIE_NAME,
} from "@/lib/player";

async function OnboardingGate() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  const onboardedFlag = cookieStore.get(PLAYER_ONBOARDED_COOKIE_NAME)?.value;

  const isOnboarded = await checkPlayerOnboarded(token, onboardedFlag);
  if (isOnboarded) {
    redirect("/play");
  }

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-20">
      <OnboardingFlow />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-paper" />}>
      <OnboardingGate />
    </Suspense>
  );
}
