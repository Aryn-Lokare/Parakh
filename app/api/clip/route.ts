import { connection, NextResponse, type NextRequest } from "next/server";
import {
  getSupabaseAdmin,
  isSupabaseConfigured,
  VOICE_CLIPS_BUCKET,
} from "@/lib/supabase";

const CLIP_PATH_REGEX = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.wav$/i;

export async function GET(request: NextRequest) {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const path = request.nextUrl.searchParams.get("path")?.trim() ?? "";
  const rawName = request.nextUrl.searchParams.get("filename")?.trim() ?? "clip.wav";
  const safeFilename = rawName.replace(/[^a-zA-Z0-9._-]/g, "_") || "clip.wav";

  if (!CLIP_PATH_REGEX.test(path)) {
    return NextResponse.json({ error: "Invalid clip path." }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage
      .from(VOICE_CLIPS_BUCKET)
      .download(path);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Clip not found." },
        { status: 404 },
      );
    }

    const buffer = await data.arrayBuffer();
    return new Response(buffer, {
      headers: {
        "Content-Type": "audio/wav",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed downloading clip." },
      { status: 500 },
    );
  }
}
