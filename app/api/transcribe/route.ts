import { NextResponse, type NextRequest } from "next/server";
import { transcribeSpokenInput } from "@/lib/sarvam";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MIN_AUDIO_BYTES = 800;

export async function POST(request: NextRequest) {
  if (!process.env.SARVAM_API_KEY) {
    return NextResponse.json(
      { error: "Speech recognition is not configured." },
      { status: 503 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Send audio as multipart form data." },
      { status: 400 },
    );
  }

  const audioEntry = formData.get("audio");
  if (!(audioEntry instanceof File)) {
    return NextResponse.json(
      { error: "No audio recording received." },
      { status: 400 },
    );
  }

  if (audioEntry.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Recording is too large. Keep it under 15 seconds." },
      { status: 400 },
    );
  }

  if (audioEntry.size < MIN_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Couldn't hear you, record again." },
      { status: 400 },
    );
  }

  const rawLang = formData.get("language");
  const language =
    typeof rawLang === "string" && VALID_LANGUAGES.has(rawLang as LanguageKey)
      ? (rawLang as LanguageKey)
      : undefined;

  const arrayBuffer = await audioEntry.arrayBuffer();
  const audioBuffer = Buffer.from(arrayBuffer);

  try {
    const result = await transcribeSpokenInput({
      audioBuffer,
      mimeType: audioEntry.type || "audio/webm",
      filename: audioEntry.name || "recording.webm",
      language,
    });

    const cleanTranscript = result.transcript.trim();
    if (cleanTranscript.length < 2) {
      return NextResponse.json(
        { error: "Couldn't hear you, record again." },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      transcript: cleanTranscript,
      detectedLanguageCode: result.languageCode,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not transcribe recording.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
