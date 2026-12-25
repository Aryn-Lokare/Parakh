import { createHash } from "node:crypto";
import { connection, NextResponse, type NextRequest } from "next/server";
import { getCsvCategoryMap } from "@/lib/csv-categories";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import {
  LANGUAGES,
  type BlindBallot,
  type LanguageCounts,
  type LanguageFilterKey,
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
    request.nextUrl.searchParams.get("language")?.trim() || "all";
  const languageFilter: LanguageFilterKey =
    rawLang === "all" || VALID_LANGUAGES.has(rawLang as LanguageKey)
      ? (rawLang as LanguageFilterKey)
      : "all";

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

  const [hindiRes, marathiRes, hinglishRes, mrEnRes, votedRes] =
    await Promise.all([
      supabase
        .from("sentences")
        .select("*", { count: "exact", head: true })
        .eq("language", "hindi")
        .eq("safety_status", "safe")
        .eq("is_approved_for_voting", true),
      supabase
        .from("sentences")
        .select("*", { count: "exact", head: true })
        .eq("language", "marathi")
        .eq("safety_status", "safe")
        .eq("is_approved_for_voting", true),
      supabase
        .from("sentences")
        .select("*", { count: "exact", head: true })
        .eq("language", "hinglish")
        .eq("safety_status", "safe")
        .eq("is_approved_for_voting", true),
      supabase
        .from("sentences")
        .select("*", { count: "exact", head: true })
        .eq("language", "marathi_english")
        .eq("safety_status", "safe")
        .eq("is_approved_for_voting", true),
      supabase
        .from("votes")
        .select("sentence_id")
        .eq("voter_session_id", sessionId),
    ]);

  const counts: LanguageCounts = {
    hindi: hindiRes.count ?? 0,
    marathi: marathiRes.count ?? 0,
    hinglish: hinglishRes.count ?? 0,
    marathi_english: mrEnRes.count ?? 0,
    all:
      (hindiRes.count ?? 0) +
      (marathiRes.count ?? 0) +
      (hinglishRes.count ?? 0) +
      (mrEnRes.count ?? 0),
  };

  const votedIds = new Set(
    (votedRes.data ?? []).map((v) => v.sentence_id as string),
  );

  const buildRowsQuery = (includeCategory: boolean) => {
    const cols = includeCategory
      ? "id, text, language, category, created_at, clips(id, model, audio_path, saaras_flagged, saaras_transcript)"
      : "id, text, language, created_at, clips(id, model, audio_path, saaras_flagged, saaras_transcript)";
    let q = supabase
      .from("sentences")
      .select(cols)
      .eq("safety_status", "safe")
      .eq("is_approved_for_voting", true)
      .order("created_at", { ascending: false })
      .range(0, 1499);
    if (languageFilter !== "all") {
      q = q.eq("language", languageFilter);
    }
    return q;
  };

  let { data: rows, error: rowsErr } = await buildRowsQuery(true);
  if (rowsErr && /category/i.test(rowsErr.message)) {
    ({ data: rows, error: rowsErr } = await buildRowsQuery(false));
  }

  if (rowsErr) {
    return NextResponse.json(
      { error: rowsErr.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const csvCategories = getCsvCategoryMap();

  const resolvedRows = ((rows ?? []) as unknown as DbSentenceRow[])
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
      const hasPro = s.clips?.some((c) => c.model === "v4_pro");
      const hasFlash = s.clips?.some((c) => c.model === "v4_flash");
      if (!hasPro || !hasFlash) return false;
      if (onlyFlagged && !s.clips.some((c) => c.saaras_flagged)) return false;
      if (onlyUnvoted && votedIds.has(s.id)) return false;
      if (onlyEmotion && s.category !== "emotion") return false;
      return true;
    });

  resolvedRows.sort((a, b) => {
    const aVoted = votedIds.has(a.id) ? 1 : 0;
    const bVoted = votedIds.has(b.id) ? 1 : 0;
    if (aVoted !== bVoted) return aVoted - bVoted;

    const aFlagged = a.clips.some((c) => c.saaras_flagged) ? 0 : 1;
    const bFlagged = b.clips.some((c) => c.saaras_flagged) ? 0 : 1;
    return aFlagged - bFlagged;
  });

  const totalMatching = resolvedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageSlice = resolvedRows.slice(start, start + pageSize);

  const items: BlindBallot[] = pageSlice.map((row) => {
    const proClip = row.clips.find((c) => c.model === "v4_pro")!;
    const flashClip = row.clips.find((c) => c.model === "v4_flash")!;
    const flip = shouldFlipOrder(row.id, sessionId);
    const first = flip ? proClip : flashClip;
    const second = flip ? flashClip : proClip;

    return {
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
      totalRows: counts.all,
      alreadyVoted: votedIds.has(row.id),
    };
  });

  return NextResponse.json(
    {
      configured: true,
      items,
      counts,
      page: safePage,
      pageSize,
      totalMatching,
      totalPages,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
