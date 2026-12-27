import { cookies } from "next/headers";
import { Suspense } from "react";
import { HomeLandingFlow } from "@/components/HomeLandingFlow";
import {
  checkPlayerOnboarded,
  PLAYER_COOKIE_NAME,
  PLAYER_ONBOARDED_COOKIE_NAME,
} from "@/lib/player";

/* Hallmark · dropped "/report" and "/vote" on "/" · Landing is always visitable; Start playing routes returning players straight to /play */
async function HomeGate() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  const onboardedFlag = cookieStore.get(PLAYER_ONBOARDED_COOKIE_NAME)?.value;

  const isOnboarded = await checkPlayerOnboarded(token, onboardedFlag);

  return <HomeLandingFlow isOnboarded={isOnboarded} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={<div className="min-h-dvh bg-[var(--color-arcade-paper)]" />}
    >
      <HomeGate />
    </Suspense>
  );
}
