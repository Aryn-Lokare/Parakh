import { connection, NextResponse } from "next/server";
import {
  getClipPublicUrl,
  getSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase";
import type { ConfirmedFailure, ReportSummary } from "@/lib/types";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.",
        configured: false,
        report: null,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("get_report_summary");

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const raw = (data ?? {}) as Partial<ReportSummary>;
  const topFailures: ConfirmedFailure[] = (raw.top_failures ?? []).map(
    (item) => ({
      ...item,
      audio_url: getClipPublicUrl(item.audio_path),
    }),
  );

  const report: ReportSummary = {
    totals: raw.totals ?? {
      sentences_checked: 0,
      saaras_flagged: 0,
      total_votes: 0,
      unique_listeners: 0,
      v4_pro_wins: 0,
      v4_flash_wins: 0,
      no_difference: 0,
      confirmed_failures: 0,
    },
    by_language: raw.by_language ?? [],
    top_failures: topFailures,
  };

  return NextResponse.json(
    { configured: true, report },
    { headers: { "Cache-Control": "no-store" } },
  );
}
