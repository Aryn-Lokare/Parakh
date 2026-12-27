import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TripTheVoiceGame } from "@/components/TripTheVoiceGame";
import {
  checkPlayerOnboarded,
  PLAYER_COOKIE_NAME,
  PLAYER_ONBOARDED_COOKIE_NAME,
} from "@/lib/player";

async function PlayGate() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  const onboardedFlag = cookieStore.get(PLAYER_ONBOARDED_COOKIE_NAME)?.value;

  const isOnboarded = await checkPlayerOnboarded(token, onboardedFlag);
  if (!isOnboarded) {
    redirect("/onboarding");
  }

  return <TripTheVoiceGame />;
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-paper" />}>
      <PlayGate />
    </Suspense>
  );
}
