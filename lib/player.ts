import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabase";

export const PLAYER_COOKIE_NAME = "parakh_player_token";

export interface PlayerRecord {
  id: string;
  cookie_token: string;
  nickname: string;
  languages: string[];
  shots: number;
  last_bonus_vote_milestone: number;
}

export async function getOrCreatePlayer(existingToken?: string | null): Promise<{
  player: PlayerRecord;
  isNewCookie: boolean;
}> {
  const supabase = getSupabaseAdmin();
  const cleanToken = existingToken?.trim();

  if (cleanToken && cleanToken.length >= 16) {
    const { data, error } = await supabase
      .from("players")
      .select("id, cookie_token, nickname, languages, shots, last_bonus_vote_milestone")
      .eq("cookie_token", cleanToken)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (data) {
      return { player: data as PlayerRecord, isNewCookie: false };
    }
  }

  const newToken = randomUUID();
  const { data: created, error: createErr } = await supabase
    .from("players")
    .insert({
      cookie_token: newToken,
      nickname: "Player",
      languages: [],
      shots: 5,
    })
    .select("id, cookie_token, nickname, languages, shots, last_bonus_vote_milestone")
    .single();

  if (createErr || !created) {
    throw new Error(
      `Failed creating player session: ${createErr?.message ?? "unknown error"}`,
    );
  }

  return { player: created as PlayerRecord, isNewCookie: true };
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
