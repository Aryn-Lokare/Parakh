import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HomeLandingFlow } from "@/components/HomeLandingFlow";
import { PLAYER_COOKIE_NAME } from "@/lib/player";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

/* Hallmark · dropped "/report" and "/vote" on "/" · Landing leads into Onboarding then Play; Report lives in Footer */
async function HomeGate() {
  if (isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value?.trim();
    if (token && token.length >= 16) {
      let shouldSkipToPlay = false;
      try {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase
          .from("players")
          .select("onboarding_done, languages")
          .eq("cookie_token", token)
          .maybeSingle();

        if (!error && data) {
          shouldSkipToPlay = Boolean(
            data.onboarding_done ||
              (Array.isArray(data.languages) && data.languages.length > 0),
          );
        }
      } catch {
        // Fall back to Landing flow on lookup error
      }
      if (shouldSkipToPlay) {
        redirect("/play");
      }
    }
  }

  return <HomeLandingFlow />;
}

export default function Home() {
  return (
    <Suspense fallback={<HomeLandingFlow />}>
      <HomeGate />
    </Suspense>
  );
}
