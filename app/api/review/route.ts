import { cookies } from "next/headers";
import { connection, NextResponse, type NextRequest } from "next/server";
import { isValidUuid } from "@/lib/game-validation";
import {
  attachReviewCookie,
  clearReviewCookie,
  isReviewConfigured,
  REVIEW_COOKIE_NAME,
  verifyReviewCookie,
  verifyReviewPassword,
} from "@/lib/review-auth";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, authenticated: false, items: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isReviewConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        authenticated: false,
        error: "Set REVIEW_PASSWORD in .env.local to enable /review.",
        items: [],
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(REVIEW_COOKIE_NAME)?.value;
  if (!verifyReviewCookie(token)) {
    return NextResponse.json(
      { configured: true, authenticated: false, items: [] },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from("sentences")
    .select(
      "id, text, language, status, safety_status, author_nickname, created_at, clips(id, audio_path, saaras_transcript, saaras_flagged)",
    )
    .eq("source", "visitor")
    .in("status", ["review", "hidden"])
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { configured: true, authenticated: true, error: error.message, items: [] },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const sentenceIds = (rows ?? []).map((r) => r.id as string);
  const [{ data: reportRows }, { data: unfairVoteRows }] =
    sentenceIds.length > 0
      ? await Promise.all([
          supabase
            .from("reports")
            .select("sentence_id, reason")
            .in("sentence_id", sentenceIds),
          supabase
            .from("votes")
            .select("sentence_id")
            .in("sentence_id", sentenceIds)
            .eq("wrong_reason", "unfair"),
        ])
      : [{ data: [] }, { data: [] }];

  const reportCount = new Map<string, number>();
  const reportReasons = new Map<string, string[]>();
  for (const r of reportRows ?? []) {
    const sid = r.sentence_id as string;
    reportCount.set(sid, (reportCount.get(sid) ?? 0) + 1);
    if (r.reason && typeof r.reason === "string" && r.reason.trim()) {
      const list = reportReasons.get(sid) ?? [];
      list.push(r.reason.trim());
      reportReasons.set(sid, list);
    }
  }

  const unfairCount = new Map<string, number>();
  for (const v of unfairVoteRows ?? []) {
    const sid = v.sentence_id as string;
    unfairCount.set(sid, (unfairCount.get(sid) ?? 0) + 1);
  }

  const items = (rows ?? []).map((row) => {
    const clip = Array.isArray(row.clips) ? row.clips[0] : null;
    const sid = row.id as string;
    return {
      sentenceId: sid,
      text: row.text,
      language: row.language,
      status: row.status,
      safetyStatus: row.safety_status,
      authorNickname: row.author_nickname ?? "Player",
      createdAt: row.created_at,
      reportCount: reportCount.get(sid) ?? 0,
      unfairVoteCount: unfairCount.get(sid) ?? 0,
      reportReasons: reportReasons.get(sid) ?? [],
      audioUrl: clip ? getClipPublicUrl(clip.audio_path) : null,
      saarasTranscript: clip?.saaras_transcript ?? null,
    };
  });

  return NextResponse.json(
    { configured: true, authenticated: true, items },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!isReviewConfigured()) {
    return NextResponse.json(
      { error: "Set REVIEW_PASSWORD in .env.local to enable /review." },
      { status: 503 },
    );
  }

  let body: {
    action?: "login" | "logout" | "decide";
    password?: string;
    sentenceId?: string;
    decision?: "approve" | "reject";
  };
  try {
    body = (await request.json()) as {
      action?: "login" | "logout" | "decide";
      password?: string;
      sentenceId?: string;
      decision?: "approve" | "reject";
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.action === "logout") {
    const res = NextResponse.json({ ok: true });
    clearReviewCookie(res);
    return res;
  }

  if (body.action === "login") {
    if (!verifyReviewPassword(body.password ?? "")) {
      return NextResponse.json(
        { error: "Incorrect review password." },
        { status: 401 },
      );
    }
    const res = NextResponse.json({ ok: true });
    attachReviewCookie(res);
    return res;
  }

  if (body.action === "decide") {
    const cookieStore = await cookies();
    const token = cookieStore.get(REVIEW_COOKIE_NAME)?.value;
    if (!verifyReviewCookie(token)) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (
      !isValidUuid(body.sentenceId) ||
      (body.decision !== "approve" && body.decision !== "reject")
    ) {
      return NextResponse.json(
        { error: "Invalid moderation decision." },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const isApprove = body.decision === "approve";
    const { error } = await supabase
      .from("sentences")
      .update({
        status: isApprove ? "public" : "rejected",
        safety_status: isApprove ? "safe" : "unsafe",
        is_approved_for_voting: isApprove,
      })
      .eq("id", body.sentenceId)
      .eq("source", "visitor");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
