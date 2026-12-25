import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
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
  category: string;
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
  const catIdx = header.indexOf("category");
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
    const category =
      (catIdx !== -1 ? cols[catIdx] : "")?.trim().toLowerCase() || "general";
    rows.push({ language, category, text, expectedReading });
  }

  return { rows, invalidRows };
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        /429|500|502|503|504|timeout|rate|network|fetch/i.test(msg);
      if (!isRetryable || attempt === attempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, attempt * 800));
    }
  }
  throw lastErr;
}

async function seedVariant(params: {
  sentenceId: string;
  row: CsvRow;
  variant: VoiceModelKey;
}) {
  const supabase = getSupabaseAdmin();
  const { audioBuffer, speaker } = await withRetry(() =>
    synthesizeSpeech({
      text: params.row.text,
      language: params.row.language,
      variant: params.variant,
    }),
  );

  const clipId = randomUUID();
  const audioPath = `${params.sentenceId}/${clipId}.wav`;

  const [uploadRes, saaras] = await Promise.all([
    supabase.storage.from(VOICE_CLIPS_BUCKET).upload(audioPath, audioBuffer, {
      contentType: "audio/wav",
      upsert: false,
    }),
    withRetry(() =>
      checkWithSaaras({
        audioBuffer,
        language: params.row.language,
        originalText: params.row.text,
        alternateText: params.row.expectedReading,
      }),
    ),
  ]);

  if (uploadRes.error) {
    throw new Error(`Storage upload failed: ${uploadRes.error.message}`);
  }

  return {
    id: clipId,
    sentence_id: params.sentenceId,
    model: params.variant,
    speaker,
    audio_path: audioPath,
    saaras_transcript: saaras.transcript,
    saaras_flagged: saaras.flagged,
  };
}

async function seedSentence(row: CsvRow) {
  const supabase = getSupabaseAdmin();

  let { data: insertedSentence, error: sentenceErr } = await supabase
    .from("sentences")
    .insert({
      text: row.text,
      language: row.language,
      category: row.category,
      source: "csv",
      safety_status: "safe",
      is_approved_for_voting: true,
    })
    .select("id")
    .single();

  if (sentenceErr && /category/i.test(sentenceErr.message)) {
    ({ data: insertedSentence, error: sentenceErr } = await supabase
      .from("sentences")
      .insert({
        text: row.text,
        language: row.language,
        source: "csv",
        safety_status: "safe",
        is_approved_for_voting: true,
      })
      .select("id")
      .single());
  }

  if (sentenceErr || !insertedSentence) {
    throw new Error(
      `Failed inserting sentence: ${sentenceErr?.message ?? "unknown error"}`,
    );
  }

  const sentenceId = insertedSentence.id as string;
  const variants: VoiceModelKey[] = ["v4_pro", "v4_flash"];

  try {
    // Run both voices (TTS + Storage upload + Saaras check) in parallel
    const clipRows = await Promise.all(
      variants.map((variant) =>
        seedVariant({ sentenceId, row, variant }),
      ),
    );

    const { error: clipErr } = await supabase.from("clips").insert(clipRows);
    if (clipErr) {
      throw new Error(`Clip insert failed: ${clipErr.message}`);
    }
  } catch (err) {
    // Clean up partial sentence so incomplete pairs never enter voting
    await supabase.from("sentences").delete().eq("id", sentenceId);
    throw err;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const allData = args.includes("--all");
  const fileArg =
    args.find((a) => a.startsWith("--file="))?.split("=")[1] ??
    "data/sample-sentences.csv";
  const limitRaw = args.find((a) => a.startsWith("--limit="))?.split("=")[1];
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const concRaw = args
    .find((a) => a.startsWith("--concurrency="))
    ?.split("=")[1];
  const concurrency = Math.max(1, Math.min(20, Number(concRaw) || 6));
  const dryRun = args.includes("--dry-run");

  const files: string[] = allData
    ? readdirSync(resolve(process.cwd(), "data"))
        .filter((f) => f.toLowerCase().endsWith(".csv"))
        .map((f) => join("data", f))
    : [fileArg];

  const rows: CsvRow[] = [];
  const invalidRows: { file: string; line: number; raw: string; reason: string }[] = [];

  for (const relFile of files) {
    const parsed = parseCsvFile(resolve(process.cwd(), relFile));
    rows.push(...parsed.rows);
    for (const inv of parsed.invalidRows) {
      invalidRows.push({ file: relFile, ...inv });
    }
  }

  const targetRows = limit ? rows.slice(0, limit) : rows;

  console.log(
    `Loaded ${rows.length} valid rows (${invalidRows.length} invalid) from ${files.join(", ")}. Target: ${targetRows.length} | Concurrency: ${concurrency}`,
  );

  if (dryRun) {
    console.log("Dry run complete. Sample rows:", targetRows.slice(0, 3));
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: existingRows, error: existErr } = await supabase
    .from("sentences")
    .select("language, text");

  if (existErr) {
    throw new Error(`Failed checking existing rows: ${existErr.message}`);
  }

  const existingKeys = new Set(
    (existingRows ?? []).map((r) => `${r.language}::${r.text}`),
  );

  const pendingRows: CsvRow[] = [];
  let skipped = 0;
  for (const row of targetRows) {
    const key = `${row.language}::${row.text}`;
    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }
    existingKeys.add(key);
    pendingRows.push(row);
  }

  console.log(
    `Skipping ${skipped} duplicate rows. Seeding ${pendingRows.length} new rows with ${concurrency} parallel workers...`,
  );

  const failures: { row: CsvRow; reason: string }[] = [];
  let succeeded = 0;
  let cursor = 0;
  const startedAt = Date.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= pendingRows.length) break;
      const row = pendingRows[idx];
      try {
        await seedSentence(row);
        succeeded++;
        console.log(
          `[${succeeded + failures.length}/${pendingRows.length}] OK (${row.language}): ${row.text.slice(0, 50)}`,
        );
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        failures.push({ row, reason });
        console.error(
          `[${succeeded + failures.length}/${pendingRows.length}] FAILED: ${reason}`,
        );
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, pendingRows.length)) }, () =>
      worker(),
    ),
  );

  if (invalidRows.length > 0 || failures.length > 0) {
    writeFileSync(
      resolve(process.cwd(), "seed-failures.json"),
      JSON.stringify({ invalidRows, failures }, null, 2),
      "utf8",
    );
    console.log("Saved failure details to seed-failures.json");
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `Done in ${elapsedSec}s. Succeeded: ${succeeded}, Skipped duplicates: ${skipped}, Failed: ${failures.length}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
