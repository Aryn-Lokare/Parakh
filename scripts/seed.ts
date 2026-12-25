import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { getSupabaseAdmin, VOICE_CLIPS_BUCKET } from "../lib/supabase";
import { checkWithSaaras, synthesizeSpeech } from "../lib/sarvam";
import type { LanguageKey, VoiceModelKey } from "../lib/types";

try {
  process.loadEnvFile(".env.local");
} catch {
  try {
    process.loadEnvFile(".env");
  } catch {
    // Env vars may already be provided by shell
  }
}

interface CsvRow {
  language: LanguageKey;
  text: string;
  expectedReading: string;
}

const VALID_LANGUAGES = new Set<LanguageKey>([
  "marathi",
  "hindi",
  "hinglish",
  "marathi_english",
]);

function normalizeLanguage(raw: string): LanguageKey | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (cleaned === "mr") return "marathi";
  if (cleaned === "hi") return "hindi";
  if (VALID_LANGUAGES.has(cleaned as LanguageKey)) {
    return cleaned as LanguageKey;
  }
  return null;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseCsvFile(filePath: string): {
  rows: CsvRow[];
  invalidRows: { line: number; raw: string; reason: string }[];
} {
  const content = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { rows: [], invalidRows: [] };

  const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const langIdx = header.findIndex((h) => h === "language" || h === "lang");
  const textIdx = header.findIndex(
    (h) => h === "text" || h === "sentence" || h === "prompt",
  );
  const expectedIdx = header.findIndex(
    (h) => h === "expected_reading" || h === "expected",
  );

  if (langIdx === -1 || textIdx === -1) {
    throw new Error(
      'CSV must include "language" and "text" (or "sentence") header columns.',
    );
  }

  const rows: CsvRow[] = [];
  const invalidRows: { line: number; raw: string; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawLang = cols[langIdx] ?? "";
    const text = (cols[textIdx] ?? "").trim();
    const language = normalizeLanguage(rawLang);

    if (!language) {
      invalidRows.push({
        line: i + 1,
        raw: lines[i],
        reason: `Unsupported language "${rawLang}"`,
      });
      continue;
    }
    if (!text) {
      invalidRows.push({
        line: i + 1,
        raw: lines[i],
        reason: "Empty sentence text",
      });
      continue;
    }

    const expectedReading =
      (expectedIdx !== -1 ? cols[expectedIdx] : "")?.trim() || text;
    rows.push({ language, text, expectedReading });
  }

  return { rows, invalidRows };
}

async function seedSentence(row: CsvRow) {
  const supabase = getSupabaseAdmin();

  const { data: insertedSentence, error: sentenceErr } = await supabase
    .from("sentences")
    .insert({
      text: row.text,
      language: row.language,
      source: "csv",
      safety_status: "safe",
      is_approved_for_voting: true,
    })
    .select("id")
    .single();

  if (sentenceErr || !insertedSentence) {
    throw new Error(
      `Failed inserting sentence: ${sentenceErr?.message ?? "unknown error"}`,
    );
  }

  const sentenceId = insertedSentence.id as string;
  const variants: VoiceModelKey[] = ["v4_pro", "v4_flash"];

  try {
    for (const variant of variants) {
      const { audioBuffer, speaker } = await synthesizeSpeech({
        text: row.text,
        language: row.language,
        variant,
      });

      const clipId = randomUUID();
      const audioPath = `${sentenceId}/${clipId}.wav`;

      const { error: uploadErr } = await supabase.storage
        .from(VOICE_CLIPS_BUCKET)
        .upload(audioPath, audioBuffer, {
          contentType: "audio/wav",
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(`Storage upload failed: ${uploadErr.message}`);
      }

      const saaras = await checkWithSaaras({
        audioBuffer,
        language: row.language,
        originalText: row.expectedReading,
      });

      const { error: clipErr } = await supabase.from("clips").insert({
        id: clipId,
        sentence_id: sentenceId,
        model: variant,
        speaker,
        audio_path: audioPath,
        saaras_transcript: saaras.transcript,
        saaras_flagged: saaras.flagged,
      });

      if (clipErr) {
        throw new Error(`Clip insert failed: ${clipErr.message}`);
      }
    }
  } catch (err) {
    // Clean up partial sentence so incomplete pairs never enter voting
    await supabase.from("sentences").delete().eq("id", sentenceId);
    throw err;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg =
    args.find((a) => a.startsWith("--file="))?.split("=")[1] ??
    "data/sample-sentences.csv";
  const limitRaw = args.find((a) => a.startsWith("--limit="))?.split("=")[1];
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const dryRun = args.includes("--dry-run");

  const fullPath = resolve(process.cwd(), fileArg);
  const { rows, invalidRows } = parseCsvFile(fullPath);
  const targetRows = limit ? rows.slice(0, limit) : rows;

  console.log(
    `Loaded ${rows.length} valid rows (${invalidRows.length} invalid) from ${fileArg}. Processing ${targetRows.length}...`,
  );

  if (dryRun) {
    console.log("Dry run complete. Sample rows:", targetRows.slice(0, 3));
    return;
  }

  const failures: { row: CsvRow; reason: string }[] = [];
  let succeeded = 0;

  for (let i = 0; i < targetRows.length; i++) {
    const row = targetRows[i];
    try {
      await seedSentence(row);
      succeeded++;
      console.log(
        `[${i + 1}/${targetRows.length}] OK (${row.language}): ${row.text.slice(0, 50)}`,
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      failures.push({ row, reason });
      console.error(`[${i + 1}/${targetRows.length}] FAILED: ${reason}`);
    }
  }

  if (invalidRows.length > 0 || failures.length > 0) {
    writeFileSync(
      resolve(process.cwd(), "seed-failures.json"),
      JSON.stringify({ invalidRows, failures }, null, 2),
      "utf8",
    );
    console.log("Saved failure details to seed-failures.json");
  }

  console.log(`Done. Succeeded: ${succeeded}, Failed: ${failures.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
