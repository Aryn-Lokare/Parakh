import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { connection, NextResponse, type NextRequest } from "next/server";
import { getCsvCategoryMap } from "@/lib/csv-categories";
import {
  attachPlayerCookie,
  getOrCreatePlayer,
  PLAYER_COOKIE_NAME,
} from "@/lib/player";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import {
  LANGUAGES,
  VOTES_PER_BONUS_SHOT,
  type BlindBallot,
  type LanguageCounts,
  type LanguageKey,
} from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));

interface DbClipRow {
  id: string;
  model: string;
  audio_path: string;
  saaras_flagged: boolean;
  saaras_transcript: string | null;
}

interface DbSentenceRow {
  id: string;
  text: string;
  language: LanguageKey;
  category?: string | null;
  source?: "csv" | "user" | "visitor";
  status?: string;
  player_id?: string | null;
  author_nickname?: string | null;
  created_at: string;
  clips: DbClipRow[];
}

function shouldFlipOrder(sentenceId: string, sessionId: string): boolean {
  const digest = createHash("sha256")
    .update(`${sentenceId}:${sessionId}`)
    .digest();
  return (digest[0] & 1) === 1;
}

export async function GET(request: NextRequest) {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.",
        configured: false,
        items: [],
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawLang =
    request.nextUrl.searchParams.get("language")?.trim() || "auto";

  const onlyFlagged = request.nextUrl.searchParams.get("flagged") === "1";
  const onlyUnvoted = request.nextUrl.searchParams.get("unvoted") === "1";
  const onlyEmotion = request.nextUrl.searchParams.get("emotion") === "1";
  const sessionId =
    request.nextUrl.searchParams.get("sessionId")?.trim() || "guest-session";

  const page = Math.max(
    1,
    Number(request.nextUrl.searchParams.get("page")) || 1,
  );
  const pageSize = Math.min(
    24,
    Math.max(1, Number(request.nextUrl.searchParams.get("pageSize")) || 10),
  );

  const supabase = getSupabaseAdmin();

  let currentPlayerId: string | null = null;
  let newPlayerToken: string | null = null;
  let playerLanguages: LanguageKey[] = [];
  let playerShots = 5;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
    const { player, isNewCookie } = await getOrCreatePlayer(token);
    currentPlayerId = player.id;
    playerShots = player.shots;
    playerLanguages = (player.languages ?? []).filter((l): l is LanguageKey =>
      VALID_LANGUAGES.has(l as LanguageKey),
    );
    if (isNewCookie) newPlayerToken = player.cookie_token;
  } catch {
    // Graceful fallback if players table isn't migrated yet
  }

  let activeFilter: "my" | "all" | LanguageKey;
  if (rawLang === "auto" || rawLang === "my") {
    activeFilter = playerLanguages.length > 0 ? "my" : "all";
  } else if (VALID_LANGUAGES.has(rawLang as LanguageKey)) {
    activeFilter = rawLang as LanguageKey;
  } else {
    activeFilter = "all";
  }

  const votedQuerySession = supabase
    .from("votes")
    .select("sentence_id")
    .eq("voter_session_id", sessionId);

  const votedQueryPlayer = currentPlayerId
    ? supabase
        .from("votes")
        .select("sentence_id")
        .eq("player_id", currentPlayerId)
    : null;

  const buildRowsQuery = (withGameCols: boolean, includeCategory: boolean) => {
    const baseCols = includeCategory
      ? "id, text, language, category, source, created_at"
      : "id, text, language, source, created_at";
    const cols = withGameCols
      ? `${baseCols}, status, player_id, author_nickname, clips(id, model, audio_path, saaras_flagged, saaras_transcript)`
      : `${baseCols}, clips(id, model, audio_path, saaras_flagged, saaras_transcript)`;

    return supabase
      .from("sentences")
      .select(cols)
      .eq("safety_status", "safe")
      .eq("is_approved_for_voting", true)
      .order("created_at", { ascending: false })
      .range(0, 1499);
  };

  const [initialRowsRes, votedSessionRes, initialVotedPlayerRes] =
    await Promise.all([
      buildRowsQuery(true, true),
      votedQuerySession,
      votedQueryPlayer ?? Promise.resolve({ data: [], error: null }),
    ]);

  let { data: rows, error: rowsErr } = initialRowsRes;
  let votedPlayerRes = initialVotedPlayerRes;

  if (rowsErr && /status|player_id/i.test(rowsErr.message)) {
    ({ data: rows, error: rowsErr } = await buildRowsQuery(false, true));
  }
  if (rowsErr && /category/i.test(rowsErr.message)) {
    ({ data: rows, error: rowsErr } = await buildRowsQuery(false, false));
  }

  if (rowsErr) {
    return NextResponse.json(
      { error: rowsErr.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (votedPlayerRes.error && /player_id/i.test(votedPlayerRes.error.message)) {
    votedPlayerRes = { data: [], error: null };
  }

  const votedIds = new Set<string>();
  for (const v of votedSessionRes.data ?? []) {
    votedIds.add(v.sentence_id as string);
  }
  for (const v of votedPlayerRes.data ?? []) {
    votedIds.add(v.sentence_id as string);
  }

  const csvCategories = getCsvCategoryMap();

  const eligibleRows = ((rows ?? []) as unknown as DbSentenceRow[])
    .map((row) => {
      const dbCat = row.category?.trim().toLowerCase();
      const category =
        dbCat && dbCat !== "general"
          ? dbCat
          : (csvCategories.get(`${row.language}::${row.text.trim()}`) ??
            "general");
      return { ...row, category };
    })
    .filter((s) => {
      if (s.status && s.status !== "public") return false;
      if (s.source === "visitor") {
        // Nobody votes on their own sentence
        if (currentPlayerId && s.player_id === currentPlayerId) return false;
        return Boolean(s.clips?.length);
      }
      const hasPro = s.clips?.some((c) => c.model === "v4_pro");
      const hasFlash = s.clips?.some((c) => c.model === "v4_flash");
      return hasPro && hasFlash;
    });

  const preferredSet = new Set<LanguageKey>(playerLanguages);
  const counts: LanguageCounts = {
    all: eligibleRows.length,
    my:
      playerLanguages.length > 0
        ? eligibleRows.filter((r) => preferredSet.has(r.language)).length
        : undefined,
    hindi: eligibleRows.filter((r) => r.language === "hindi").length,
    marathi: eligibleRows.filter((r) => r.language === "marathi").length,
    hinglish: eligibleRows.filter((r) => r.language === "hinglish").length,
    marathi_english: eligibleRows.filter((r) => r.language === "marathi_english")
      .length,
  };

  const matchesLanguage = (lang: LanguageKey) => {
    if (activeFilter === "my") return preferredSet.has(lang);
    if (activeFilter !== "all") return lang === activeFilter;
    return true;
  };

  const visitorInFilter = eligibleRows.filter(
    (s) => s.source === "visitor" && matchesLanguage(s.language),
  );
  const unvotedVisitorInFilter = visitorInFilter.filter(
    (s) => !votedIds.has(s.id),
  );

  let feedMode: "visitor" | "csv_fallback";
  let filteredRows: typeof eligibleRows;

  if (unvotedVisitorInFilter.length > 0) {
    feedMode = "visitor";
    filteredRows = onlyUnvoted ? unvotedVisitorInFilter : visitorInFilter;
    filteredRows.sort((a, b) => {
      const aVoted = votedIds.has(a.id) ? 1 : 0;
      const bVoted = votedIds.has(b.id) ? 1 : 0;
      if (aVoted !== bVoted) return aVoted - bVoted;
      return b.created_at.localeCompare(a.created_at);
    });
  } else {
    feedMode = "csv_fallback";
    filteredRows = eligibleRows.filter((s) => {
      if (s.source === "visitor") return false;
      if (!matchesLanguage(s.language)) return false;
      if (onlyFlagged && !s.clips.some((c) => c.saaras_flagged)) return false;
      if (onlyUnvoted && votedIds.has(s.id)) return false;
      if (onlyEmotion && s.category !== "emotion") return false;
      return true;
    });
    filteredRows.sort((a, b) => {
      const aVoted = votedIds.has(a.id) ? 1 : 0;
      const bVoted = votedIds.has(b.id) ? 1 : 0;
      if (aVoted !== bVoted) return aVoted - bVoted;
      const aFlagged = a.clips.some((c) => c.saaras_flagged) ? 0 : 1;
      const bFlagged = b.clips.some((c) => c.saaras_flagged) ? 0 : 1;
      if (aFlagged !== bFlagged) return aFlagged - bFlagged;
      return b.created_at.localeCompare(a.created_at);
    });
  }

  const totalMatching = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageSlice = filteredRows.slice(start, start + pageSize);

  const items: BlindBallot[] = pageSlice.map((row) => {
    if (row.source === "visitor") {
      const clip =
        row.clips.find((c) => c.model === "v4_pro") ?? row.clips[0];
      return {
        ballotType: "single",
        source: "visitor",
        sentenceId: row.id,
        text: row.text,
        language: row.language,
        category: row.category,
        authorNickname: row.author_nickname ?? "Player",
        clipA: {
          id: clip.id,
          url: getClipPublicUrl(clip.audio_path),
          saarasFlagged: clip.saaras_flagged,
          saarasTranscript: clip.saaras_transcript,
        },
        clipB: null,
        remainingCount: totalMatching,
        totalRows: totalMatching,
        alreadyVoted: votedIds.has(row.id),
      };
    }

    const proClip = row.clips.find((c) => c.model === "v4_pro")!;
    const flashClip = row.clips.find((c) => c.model === "v4_flash")!;
    const flip = shouldFlipOrder(row.id, sessionId);
    const first = flip ? proClip : flashClip;
    const second = flip ? flashClip : proClip;

    return {
      ballotType: "pair",
      source: row.source ?? "csv",
      sentenceId: row.id,
      text: row.text,
      language: row.language,
      category: row.category,
      clipA: {
        id: first.id,
        url: getClipPublicUrl(first.audio_path),
        saarasFlagged: first.saaras_flagged,
        saarasTranscript: first.saaras_transcript,
      },
      clipB: {
        id: second.id,
        url: getClipPublicUrl(second.audio_path),
        saarasFlagged: second.saaras_flagged,
        saarasTranscript: second.saaras_transcript,
      },
      remainingCount: totalMatching,
      totalRows: totalMatching,
      alreadyVoted: votedIds.has(row.id),
    };
  });

  const playerTotalVotes = (votedPlayerRes.data ?? []).length;

  const res = NextResponse.json(
    {
      configured: true,
      feedMode,
      items,
      counts,
      activeFilter,
      playerLanguages,
      playerTotalVotes,
      playerVotesTowardNextShot: playerTotalVotes % VOTES_PER_BONUS_SHOT,
      playerShots,
      page: safePage,
      pageSize,
      totalMatching,
      totalPages,
    },
    { headers: { "Cache-Control": "no-store" } },
  );

  if (newPlayerToken) {
    attachPlayerCookie(res, newPlayerToken);
  }
  return res;
}
