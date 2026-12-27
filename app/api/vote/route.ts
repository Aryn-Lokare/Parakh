import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { isValidSessionId, isValidUuid } from "@/lib/game-validation";
import {
  attachPlayerCookie,
  getOrCreatePlayer,
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import { maybeHideReportedSentence } from "@/lib/sentence-moderation";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type {
  VisitorVerdict,
  VotePayload,
  VotePreference,
  WrongReasonKey,
} from "@/lib/types";

const VALID_PREFERENCES = new Set<VotePreference>([
  "a_better",
  "b_better",
  "no_difference",
]);
const VALID_VERDICTS = new Set<VisitorVerdict>(["correct", "wrong"]);
const VALID_WRONG_REASONS = new Set<WrongReasonKey>([
  "number",
  "name",
  "pronunciation",
  "unfair",
]);

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: Partial<VotePayload>;
  try {
    body = (await request.json()) as Partial<VotePayload>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.playedBoth) {
    return NextResponse.json(
      { error: "Please listen to the full audio before voting." },
      { status: 400 },
    );
  }

  if (
    !isValidUuid(body.sentenceId) ||
    !isValidUuid(body.clipAId) ||
    !isValidSessionId(body.sessionId)
  ) {
    return NextResponse.json(
      { error: "Missing or invalid vote fields." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();

  let playerId: string | null = null;
  let newPlayerToken: string | null = null;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
    const { player, isNewCookie } = await getOrCreatePlayer(token);
    playerId = player.id;
    if (isNewCookie) newPlayerToken = player.cookie_token;
  } catch {
    // Graceful fallback if migration isn't run yet
  }

  const cleanReason = (body.reason ?? "").trim();
  const isSingleVisitorVote =
    body.ballotType === "single" || (!body.clipBId && Boolean(body.verdict));

  if (isSingleVisitorVote) {
    if (!body.verdict || !VALID_VERDICTS.has(body.verdict)) {
      return NextResponse.json(
        { error: "Select Said correctly or Something is wrong." },
        { status: 400 },
      );
    }

    const wrongReason =
      body.verdict === "wrong" &&
      body.wrongReason &&
      VALID_WRONG_REASONS.has(body.wrongReason)
        ? body.wrongReason
        : null;

    const [{ data: sentence }, { data: clip }] = await Promise.all([
      supabase
        .from("sentences")
        .select(
          "id, source, player_id, author_nickname, status, safety_status, is_approved_for_voting",
        )
        .eq("id", body.sentenceId)
        .maybeSingle(),
      supabase
        .from("clips")
        .select("id, sentence_id")
        .eq("id", body.clipAId)
        .maybeSingle(),
    ]);

    if (!sentence || !clip || clip.sentence_id !== sentence.id) {
      return NextResponse.json(
        { error: "Sentence or clip not found." },
        { status: 404 },
      );
    }

    if (sentence.status !== "public" || sentence.safety_status !== "safe") {
      return NextResponse.json(
        { error: "This sentence is not open for public voting." },
        { status: 400 },
      );
    }

    const isSelfVote = Boolean(
      playerId && sentence.player_id && sentence.player_id === playerId,
    );
    if (isSelfVote && sentence.is_approved_for_voting) {
      const ownRes = NextResponse.json({
        ok: true,
        alreadyVoted: true,
        publishedToVote: true,
        awardedShots: 0,
      });
      if (newPlayerToken) attachPlayerCookie(ownRes, newPlayerToken);
      return ownRes;
    }

    // Check duplicate by session OR player_id
    const [{ data: dupSession }, { data: dupPlayer }] = await Promise.all([
      supabase
        .from("votes")
        .select("id")
        .eq("sentence_id", body.sentenceId)
        .eq("voter_session_id", body.sessionId)
        .maybeSingle(),
      playerId
        ? supabase
            .from("votes")
            .select("id")
            .eq("sentence_id", body.sentenceId)
            .eq("player_id", playerId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (dupSession || dupPlayer) {
      const alreadyRes = NextResponse.json({
        ok: true,
        alreadyVoted: true,
        awardedShots: 0,
      });
      if (newPlayerToken) attachPlayerCookie(alreadyRes, newPlayerToken);
      return alreadyRes;
    }

    const voteInsertRow = {
      sentence_id: body.sentenceId,
      clip_a_id: body.clipAId,
      clip_b_id: null,
      preference: null as string | null,
      a_wrong: body.verdict === "wrong",
      b_wrong: false,
      a_wrong_tone: false,
      b_wrong_tone: false,
      verdict: body.verdict,
      wrong_reason: wrongReason,
      reason: cleanReason ? cleanReason.slice(0, 500) : null,
      voter_session_id: body.sessionId,
      player_id: playerId,
    };

    let { error: insertErr } = await supabase.from("votes").insert(voteInsertRow);

    if (
      insertErr?.code === "23502" &&
      /preference/i.test(insertErr.message)
    ) {
      ({ error: insertErr } = await supabase
        .from("votes")
        .insert({ ...voteInsertRow, preference: "no_difference" }));
    }

    if (insertErr) {
      if (insertErr.code === "23505") {
        const dupRes = NextResponse.json({
          ok: true,
          alreadyVoted: true,
          awardedShots: 0,
        });
        if (newPlayerToken) attachPlayerCookie(dupRes, newPlayerToken);
        return dupRes;
      }
      if (insertErr.code === "23502") {
        return NextResponse.json(
          {
            error:
              "Database migration incomplete: run supabase/trip_the_voice_migration.sql in Supabase SQL Editor.",
          },
          { status: 503 },
        );
      }
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    let publishedToVote = Boolean(sentence.is_approved_for_voting);
    if (
      isSelfVote &&
      !publishedToVote &&
      sentence.status === "public" &&
      sentence.safety_status === "safe"
    ) {
      const { error: approveErr } = await supabase
        .from("sentences")
        .update({ is_approved_for_voting: true })
        .eq("id", body.sentenceId)
        .eq("player_id", playerId);
      if (!approveErr) {
        publishedToVote = true;
      }
    }

    let hidden = false;
    if (wrongReason === "unfair") {
      const hideResult = await maybeHideReportedSentence(
        supabase,
        body.sentenceId,
      );
      hidden = hideResult.hidden;
    }

    const { data: tripRes } = await supabase.rpc("try_reward_confirmed_trip", {
      p_sentence_id: body.sentenceId,
    });

    let awardedShots = 0;
    let shotsLeft: number | undefined;
    let totalVotes: number | undefined;
    if (playerId && !isSelfVote) {
      const { data: bonusRes } = await supabase.rpc("award_vote_bonus_shot", {
        p_player_id: playerId,
      });
      awardedShots = Number(bonusRes?.awarded_shots ?? 0);
      if (typeof bonusRes?.shots_left === "number") {
        shotsLeft = bonusRes.shots_left;
      }
      if (typeof bonusRes?.total_votes === "number") {
        totalVotes = bonusRes.total_votes;
      }
    }

    const okRes = NextResponse.json({
      ok: true,
      hidden,
      publishedToVote,
      tripConfirmed: Boolean(tripRes?.confirmed),
      crowdStats: !isSelfVote
        ? {
            total: Number(tripRes?.other_total ?? 0),
            wrong: Number(tripRes?.other_wrong ?? 0),
            authorNickname:
              sentence.author_nickname && sentence.author_nickname !== "Player"
                ? sentence.author_nickname
                : null,
          }
        : undefined,
      awardedShots,
      shotsLeft,
      totalVotes,
      votesTowardNextShot:
        typeof totalVotes === "number" ? totalVotes % 5 : undefined,
    });
    if (newPlayerToken) attachPlayerCookie(okRes, newPlayerToken);
    return okRes;
  }

  // Standard 2-clip CSV blind comparison vote
  if (
    !isValidUuid(body.clipBId) ||
    !body.preference ||
    !VALID_PREFERENCES.has(body.preference)
  ) {
    return NextResponse.json(
      { error: "Missing or invalid vote fields." },
      { status: 400 },
    );
  }

  const aWrongTone = Boolean(body.aWrongTone);
  const bWrongTone = Boolean(body.bWrongTone);

  const { error } = await supabase.rpc("submit_vote", {
    p_sentence_id: body.sentenceId,
    p_clip_a_id: body.clipAId,
    p_clip_b_id: body.clipBId,
    p_preference: body.preference,
    p_a_wrong: Boolean(body.aWrong),
    p_b_wrong: Boolean(body.bWrong),
    p_reason: cleanReason.slice(0, 500),
    p_session_id: body.sessionId,
    p_a_wrong_tone: aWrongTone,
    p_b_wrong_tone: bWrongTone,
  });

  if (error) {
    if (/function .*submit_vote|PGRST202|42883/i.test(error.message)) {
      const toneTags: string[] = [];
      if (aWrongTone) toneTags.push("Clip A wrong tone");
      if (bWrongTone) toneTags.push("Clip B wrong tone");
      const fallbackReason =
        toneTags.length > 0
          ? `[${toneTags.join(", ")}] ${cleanReason}`.trim()
          : cleanReason;

      const { error: fallbackErr } = await supabase.rpc("submit_vote", {
        p_sentence_id: body.sentenceId,
        p_clip_a_id: body.clipAId,
        p_clip_b_id: body.clipBId,
        p_preference: body.preference,
        p_a_wrong: Boolean(body.aWrong) || aWrongTone,
        p_b_wrong: Boolean(body.bWrong) || bWrongTone,
        p_reason: fallbackReason.slice(0, 500),
        p_session_id: body.sessionId,
      });

      if (fallbackErr) {
        return NextResponse.json(
          { error: fallbackErr.message },
          { status: 400 },
        );
      }
    } else {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  let awardedShots = 0;
  let shotsLeft: number | undefined;
  let totalVotes: number | undefined;
  if (playerId) {
    try {
      await supabase
        .from("votes")
        .update({ player_id: playerId })
        .eq("sentence_id", body.sentenceId)
        .eq("voter_session_id", body.sessionId)
        .is("player_id", null);

      const { data: bonusRes } = await supabase.rpc("award_vote_bonus_shot", {
        p_player_id: playerId,
      });
      awardedShots = Number(bonusRes?.awarded_shots ?? 0);
      if (typeof bonusRes?.shots_left === "number") {
        shotsLeft = bonusRes.shots_left;
      }
      if (typeof bonusRes?.total_votes === "number") {
        totalVotes = bonusRes.total_votes;
      }
    } catch {
      // Non-fatal if migration isn't run yet
    }
  }

  const res = NextResponse.json({
    ok: true,
    awardedShots,
    shotsLeft,
    totalVotes,
    votesTowardNextShot:
      typeof totalVotes === "number" ? totalVotes % 5 : undefined,
  });
  if (newPlayerToken) attachPlayerCookie(res, newPlayerToken);
  return res;
}
