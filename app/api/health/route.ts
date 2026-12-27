import { connection, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  await connection();

  const supabaseConfigured = isSupabaseConfigured();
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY);
  const ok = supabaseConfigured && sarvamConfigured;

  return NextResponse.json(
    {
      ok,
      status: ok ? "healthy" : "degraded",
      checks: {
        supabase: supabaseConfigured,
        sarvam: sarvamConfigured,
      },
    },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
