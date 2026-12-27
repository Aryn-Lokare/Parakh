import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { inferLanguageFromSarvamStt } from "@/lib/language-detect";
import {
  checkPlayerOnboarded,
  hashRequestIp,
  PLAYER_COOKIE_NAME,
  PLAYER_ONBOARDED_COOKIE_NAME,
} from "@/lib/player";
import { transcribeSpokenInput } from "@/lib/sarvam";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LANGUAGES, type LanguageKey } from "@/lib/types";

const VALID_LANGUAGES = new Set<LanguageKey>(LANGUAGES.map((l) => l.key));
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MIN_AUDIO_BYTES = 800;
const TRANSCRIBE_WINDOW_MS = 10 * 60 * 1000;
const TRANSCRIBE_LIMIT_PER_WINDOW = 180;
const transcribeRateMap = new Map<string, number[]>();

function isTranscribeRateLimited(ipHash: string): boolean {
  const now = Date.now();
  if (transcribeRateMap.size > 2000) {
    for (const [k, times] of transcribeRateMap.entries()) {
      if (times.every((t) => now - t > TRANSCRIBE_WINDOW_MS)) {
        transcribeRateMap.delete(k);
      }
    }
  }
  const recent = (transcribeRateMap.get(ipHash) ?? []).filter(
    (t) => now - t <= TRANSCRIBE_WINDOW_MS,
  );
  if (recent.length >= TRANSCRIBE_LIMIT_PER_WINDOW) {
    transcribeRateMap.set(ipHash, recent);
    return true;
  }
  recent.push(now);
  transcribeRateMap.set(ipHash, recent);
  return false;
}

export async function POST(request: NextRequest) {
  if (!process.env.SARVAM_API_KEY) {
    return NextResponse.json(
      { error: "Speech recognition is not configured." },
      { status: 503 },
    );
  }

  if (isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
    const onboardedFlag = cookieStore.get(PLAYER_ONBOARDED_COOKIE_NAME)?.value;
    const onboarded = await checkPlayerOnboarded(token, onboardedFlag);
    if (!onboarded) {
      return NextResponse.json(
        { error: "Complete onboarding before using voice input." },
        { status: 401 },
      );
    }
  }

  if (isTranscribeRateLimited(hashRequestIp(request))) {
    return NextResponse.json(
      { error: "Too many speech recordings right now. Try again shortly." },
      { status: 429 },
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
  const isLivePartial = formData.get("live") === "1";
  const isExplicit =
    typeof rawLang === "string" &&
    rawLang !== "auto" &&
    VALID_LANGUAGES.has(rawLang as LanguageKey);
  const language = isExplicit ? (rawLang as LanguageKey) : undefined;

  const arrayBuffer = await audioEntry.arrayBuffer();
  const audioBuffer = Buffer.from(arrayBuffer);

  try {
    const result = await transcribeSpokenInput({
      audioBuffer,
      mimeType: audioEntry.type || "audio/webm",
      filename: audioEntry.name || "recording.webm",
      language,
      autoDetect: !isExplicit,
    });

    const cleanTranscript = result.transcript.trim();
    if (cleanTranscript.length < 2) {
      if (isLivePartial) {
        return NextResponse.json({
          ok: true,
          transcript: "",
          detectedLanguageCode: null,
          suggestedLanguage: null,
        });
      }
      return NextResponse.json(
        { error: "Couldn't hear you, record again." },
        { status: 400 },
      );
    }

    const suggestedLanguage = inferLanguageFromSarvamStt(
      cleanTranscript,
      result.languageCode,
    );

    return NextResponse.json({
      ok: true,
      transcript: cleanTranscript,
      detectedLanguageCode: result.languageCode,
      suggestedLanguage,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not transcribe recording.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
