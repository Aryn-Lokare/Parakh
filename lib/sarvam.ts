import { SarvamAIClient, type SarvamAI } from "sarvamai";
import { normalizeForCompare } from "./text-normalize";
import type { LanguageKey, VoiceModelKey } from "./types";

let sarvamClient: SarvamAIClient | null = null;

function getSarvamClient(): SarvamAIClient {
  if (sarvamClient) return sarvamClient;
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    throw new Error("Missing SARVAM_API_KEY environment variable.");
  }
  sarvamClient = new SarvamAIClient({ apiSubscriptionKey: apiKey });
  return sarvamClient;
}

const LANGUAGE_TO_BCP47: Record<
  LanguageKey,
  SarvamAI.TextToSpeechLanguage
> = {
  marathi: "mr-IN",
  hindi: "hi-IN",
  hinglish: "hi-IN",
  marathi_english: "mr-IN",
};

const LANGUAGE_TO_STT_MODE: Record<LanguageKey, SarvamAI.Mode> = {
  marathi: "transcribe",
  hindi: "transcribe",
  hinglish: "codemix",
  marathi_english: "codemix",
};

export function getVoiceConfig(variant: VoiceModelKey): {
  model: SarvamAI.TextToSpeechModel;
  speaker: SarvamAI.TextToSpeechSpeaker;
} {
  if (variant === "v4_pro") {
    const model = process.env.SARVAM_TTS_MODEL_PRO;
    if (!model) {
      throw new Error("Missing SARVAM_TTS_MODEL_PRO environment variable.");
    }
    return {
      model: model as SarvamAI.TextToSpeechModel,
      speaker: (process.env.SARVAM_TTS_SPEAKER_PRO ||
        "simran_enhi_companion") as SarvamAI.TextToSpeechSpeaker,
    };
  }

  const model = process.env.SARVAM_TTS_MODEL_FLASH;
  if (!model) {
    throw new Error("Missing SARVAM_TTS_MODEL_FLASH environment variable.");
  }
  return {
    model: model as SarvamAI.TextToSpeechModel,
    speaker: (process.env.SARVAM_TTS_SPEAKER_FLASH ||
      "shubh_enhi_ads") as SarvamAI.TextToSpeechSpeaker,
  };
}

function isTransientSarvamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|rate.?limit|timeout|timed out|503|502|ECONNRESET|ETIMEDOUT|abort/i.test(
    msg,
  );
}

export async function synthesizeSpeech(params: {
  text: string;
  language: LanguageKey;
  variant: VoiceModelKey;
}): Promise<{ audioBuffer: Buffer; speaker: string }> {
  const client = getSarvamClient();
  const { model, speaker } = getVoiceConfig(params.variant);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.textToSpeech.convert(
        {
          text: params.text,
          language_code: LANGUAGE_TO_BCP47[params.language],
          model,
          speaker,
          output_audio_codec: "wav",
        },
        {
          timeoutInSeconds: 20,
          maxRetries: 0,
        },
      );

      const base64Audio = response.audios?.[0];
      if (!base64Audio) {
        throw new Error(`Sarvam TTS returned empty audio for ${params.variant}`);
      }

      return {
        audioBuffer: Buffer.from(base64Audio, "base64"),
        speaker,
      };
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && isTransientSarvamError(err)) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      break;
    }
  }

  if (isTransientSarvamError(lastErr)) {
    throw new Error(
      "Voice generator is busy or timed out after retrying. Your shot was refunded — please try again.",
    );
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Voice generation failed. Your shot was refunded.");
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length];
}

export function computeSaarasMismatch(
  originalText: string,
  transcript: string,
  alternateText?: string,
): { flagged: boolean; similarity: number } {
  const normTrans = normalizeForCompare(transcript);

  if (!normTrans) {
    return { flagged: true, similarity: 0 };
  }

  const candidates = [originalText, alternateText].filter(
    (v): v is string => Boolean(v && v.trim()),
  );

  let bestSimilarity = 0;
  for (const candidate of candidates) {
    const normOrig = normalizeForCompare(candidate);
    const maxLen = Math.max(normOrig.length, normTrans.length, 1);
    const dist = levenshteinDistance(normOrig, normTrans);
    const similarity = Math.max(0, 1 - dist / maxLen);
    if (similarity > bestSimilarity) {
      bestSimilarity = similarity;
    }
  }

  // Flag potential pronunciation/omission/hallucination mismatches
  return {
    flagged: bestSimilarity < 0.78,
    similarity: Number(bestSimilarity.toFixed(3)),
  };
}

export async function checkWithSaaras(params: {
  audioBuffer: Buffer;
  language: LanguageKey;
  originalText: string;
  alternateText?: string;
}): Promise<{ transcript: string; flagged: boolean; similarity: number }> {
  const client = getSarvamClient();
  const sttModel = (process.env.SARVAM_STT_MODEL ||
    "saaras:v4") as SarvamAI.SpeechToTextModel;

  const response = await client.speechToText.transcribe({
    file: {
      data: params.audioBuffer,
      filename: "clip.wav",
      contentType: "audio/wav",
    },
    model: sttModel,
    mode: LANGUAGE_TO_STT_MODE[params.language],
    language_code: LANGUAGE_TO_BCP47[params.language],
  });

  const transcript = response.transcript ?? "";
  const { flagged, similarity } = computeSaarasMismatch(
    params.originalText,
    transcript,
    params.alternateText,
  );

  return { transcript, flagged, similarity };
}

const ALLOWED_STT_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mpeg3",
  "audio/x-mpeg-3",
  "audio/x-mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/pcm_s16le",
  "audio/l16",
  "audio/raw",
  "application/octet-stream",
  "audio/aac",
  "audio/x-aac",
  "audio/aiff",
  "audio/x-aiff",
  "audio/ogg",
  "audio/opus",
  "audio/flac",
  "audio/x-flac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/amr",
  "audio/x-ms-wma",
  "audio/webm",
  "video/webm",
]);

function normalizeSttContentType(rawMime: string, filename: string): string {
  const base = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_STT_MIMES.has(base)) return base;
  const ext = filename.split(".").pop()?.trim().toLowerCase();
  if (ext === "mp4" || ext === "m4a") return "audio/mp4";
  if (ext === "ogg") return "audio/ogg";
  if (ext === "opus") return "audio/opus";
  if (ext === "wav") return "audio/wav";
  if (ext === "mp3") return "audio/mpeg";
  return "audio/webm";
}

export async function transcribeSpokenInput(params: {
  audioBuffer: Buffer;
  mimeType: string;
  filename: string;
  language?: LanguageKey;
  autoDetect?: boolean;
}): Promise<{ transcript: string; languageCode: string | null }> {
  const client = getSarvamClient();
  const sttModel = (process.env.SARVAM_STT_MODEL ||
    "saaras:v4") as SarvamAI.SpeechToTextModel;
  const contentType = normalizeSttContentType(params.mimeType, params.filename);

  const useAuto = Boolean(params.autoDetect || !params.language);
  const mode: SarvamAI.Mode = useAuto
    ? "codemix"
    : LANGUAGE_TO_STT_MODE[params.language!];
  const languageCode: SarvamAI.SpeechToTextLanguage = useAuto
    ? "unknown"
    : LANGUAGE_TO_BCP47[params.language!];

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.speechToText.transcribe(
        {
          file: {
            data: params.audioBuffer,
            filename: params.filename,
            contentType,
          },
          model: sttModel,
          mode,
          language_code: languageCode,
        },
        {
          timeoutInSeconds: 18,
          maxRetries: 0,
        },
      );

      return {
        transcript: (response.transcript ?? "").trim(),
        languageCode: response.language_code ?? null,
      };
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && isTransientSarvamError(err)) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      break;
    }
  }

  if (isTransientSarvamError(lastErr)) {
    throw new Error(
      "Speech transcription is busy or timed out. Please try recording again or type your sentence.",
    );
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Could not transcribe speech recording.");
}
