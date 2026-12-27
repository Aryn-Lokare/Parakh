import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { validateNickname } from "@/lib/game-validation";
import {
  attachOnboardedCookie,
  attachPlayerCookie,
  getOrCreatePlayer,
  isDefaultNickname,
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import { checkTextSafety } from "@/lib/safety";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: {
    nickname?: string;
    languages?: string[];
    mode?: "play" | "vote";
  };
  try {
    body = (await request.json()) as {
      nickname?: string;
      languages?: string[];
      mode?: "play" | "vote";
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawLangs = Array.isArray(body.languages) ? body.languages : [];
  const languages = Array.from(
    new Set(
      rawLangs.filter((l): l is LanguageKey =>
        VALID_LANGUAGES.has(l as LanguageKey),
      ),
    ),
  );

  if (languages.length === 0) {
    return NextResponse.json(
      { error: "Select at least one language you are comfortable with." },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  let playerState: Awaited<ReturnType<typeof getOrCreatePlayer>>;
  try {
    playerState = await getOrCreatePlayer(token);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const { player, isNewCookie } = playerState;
  const rawNick = body.nickname ?? "";
  const trimmedNick = rawNick.trim().replace(/\s+/g, " ");

  let nextNickname = player.nickname || "Player";
  const shouldValidateNick = body.mode !== "vote" || trimmedNick.length > 0;

  if (shouldValidateNick) {
    const nickCheck = validateNickname(rawNick);
    if (!nickCheck.ok) {
      return NextResponse.json({ error: nickCheck.error }, { status: 400 });
    }

    const safety = await checkTextSafety(`Display nickname: ${nickCheck.nickname}`);
    if (safety.verdict === "unsafe") {
      return NextResponse.json(
        { error: "Please choose a different nickname." },
        { status: 400 },
      );
    }

    nextNickname = nickCheck.nickname;
  }

  const supabase = getSupabaseAdmin();
  let { error: updateErr } = await supabase
    .from("players")
    .update({
      nickname: nextNickname,
      languages,
      onboarding_done: true,
    })
    .eq("id", player.id);

  if (updateErr && /onboarding_done/i.test(updateErr.message)) {
    const legacy = await supabase
      .from("players")
      .update({
        nickname: nextNickname,
        languages,
      })
      .eq("id", player.id);
    updateErr = legacy.error;
  }

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 400 });
  }

  const res = NextResponse.json({
    ok: true,
    onboarded: true,
    player: {
      id: player.id,
      nickname: nextNickname,
      languages,
      shots: player.shots,
      onboardingDone: true,
      needsNickname: isDefaultNickname(nextNickname),
    },
  });
  if (isNewCookie) attachPlayerCookie(res, player.cookie_token);
  attachOnboardedCookie(res);
  return res;
}
