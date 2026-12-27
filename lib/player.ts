import { createHash, randomUUID } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";

export const PLAYER_COOKIE_NAME = "parakh_player_token";
export const PLAYER_ONBOARDED_COOKIE_NAME = "parakh_onboarded";

export function isDefaultNickname(nickname?: string | null): boolean {
  const clean = (nickname ?? "").trim().toLowerCase();
  return !clean || clean === "player";
}

export function hashRequestIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const firstIp = forwarded?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const rawIp = firstIp || realIp || "local-unknown";
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 12) || "parakh";
  return createHash("sha256").update(`${salt}:${rawIp}`).digest("hex").slice(0, 32);
}

export interface PlayerRecord {
  id: string;
  cookie_token: string;
  nickname: string;
  languages: string[];
  shots: number;
  last_bonus_vote_milestone: number;
  onboarding_done: boolean;
}

export async function getOrCreatePlayer(existingToken?: string | null): Promise<{
  player: PlayerRecord;
  isNewCookie: boolean;
}> {
  const supabase = getSupabaseAdmin();
  const cleanToken = existingToken?.trim();

  const selectWithOnboarding =
    "id, cookie_token, nickname, languages, shots, last_bonus_vote_milestone, onboarding_done";
  const selectLegacy =
    "id, cookie_token, nickname, languages, shots, last_bonus_vote_milestone";

  if (cleanToken && cleanToken.length >= 16) {
    let { data, error } = await supabase
      .from("players")
      .select(selectWithOnboarding)
      .eq("cookie_token", cleanToken)
      .maybeSingle();

    if (error && /onboarding_done/i.test(error.message)) {
      const legacy = await supabase
        .from("players")
        .select(selectLegacy)
        .eq("cookie_token", cleanToken)
        .maybeSingle();
      error = legacy.error;
      data = legacy.data
        ? {
            ...legacy.data,
            onboarding_done:
              Array.isArray(legacy.data.languages) &&
              legacy.data.languages.length > 0,
          }
        : null;
    }

    if (error) {
      throw new Error(error.message);
    }
    if (data) {
      return {
        player: {
          ...(data as Omit<PlayerRecord, "onboarding_done">),
          onboarding_done: Boolean(
            (data as { onboarding_done?: boolean }).onboarding_done ||
              (Array.isArray(data.languages) && data.languages.length > 0),
          ),
        },
        isNewCookie: false,
      };
    }
  }

  const newToken = randomUUID();
  let { data: created, error: createErr } = await supabase
    .from("players")
    .insert({
      cookie_token: newToken,
      nickname: "Player",
      languages: [],
      shots: 5,
      onboarding_done: false,
    })
    .select(selectWithOnboarding)
    .single();

  if (createErr && /onboarding_done/i.test(createErr.message)) {
    const legacyCreate = await supabase
      .from("players")
      .insert({
        cookie_token: newToken,
        nickname: "Player",
        languages: [],
        shots: 5,
      })
      .select(selectLegacy)
      .single();
    createErr = legacyCreate.error;
    created = legacyCreate.data
      ? { ...legacyCreate.data, onboarding_done: false }
      : null;
  }

  if (createErr || !created) {
    throw new Error(
      `Failed creating player session: ${createErr?.message ?? "unknown error"}`,
    );
  }

  return {
    player: {
      ...(created as Omit<PlayerRecord, "onboarding_done">),
      onboarding_done: Boolean(
        (created as { onboarding_done?: boolean }).onboarding_done,
      ),
    },
    isNewCookie: true,
  };
}

export function attachPlayerCookie(res: NextResponse, token: string): void {
  res.cookies.set(PLAYER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === "production",
  });
}

export function attachOnboardedCookie(res: NextResponse): void {
  res.cookies.set(PLAYER_ONBOARDED_COOKIE_NAME, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function checkPlayerOnboarded(
  token?: string | null,
  onboardedCookie?: string | null,
): Promise<boolean> {
  const cleanToken = token?.trim();
  if (!isSupabaseConfigured()) {
    return onboardedCookie === "1";
  }
  if (!cleanToken || cleanToken.length < 16) {
    return false;
  }

  try {
    const supabase = getSupabaseAdmin();
    let { data, error } = await supabase
      .from("players")
      .select("onboarding_done, languages")
      .eq("cookie_token", cleanToken)
      .maybeSingle();

    if (error && /onboarding_done/i.test(error.message)) {
      const legacy = await supabase
        .from("players")
        .select("languages")
        .eq("cookie_token", cleanToken)
        .maybeSingle();
      error = legacy.error;
      data = legacy.data
        ? {
            onboarding_done:
              Array.isArray(legacy.data.languages) &&
              legacy.data.languages.length > 0,
            languages: legacy.data.languages,
          }
        : null;
    }

    if (error || !data) {
      return false;
    }

    return Boolean(
      data.onboarding_done ||
        (Array.isArray(data.languages) && data.languages.length > 0),
    );
  } catch {
    return onboardedCookie === "1";
  }
}
