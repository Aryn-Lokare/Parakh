import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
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

interface TestRow {
  id: string;
  category: string;
  language: LanguageKey;
  sentence: string;
  expectedReading: string;
  whatItTests: string;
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

function parseTestCsv(filePath: string): TestRow[] {
  const content = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));

  const idIdx = idx(["id"]);
  const catIdx = idx(["category"]);
  const langIdx = idx(["language", "lang"]);
  const sentIdx = idx(["sentence", "text", "prompt"]);
  const expIdx = idx(["expected_reading", "expected"]);
  const testsIdx = idx(["what_it_tests"]);

  if (langIdx === -1 || sentIdx === -1) {
    throw new Error('CSV must include "language" and "sentence" columns.');
  }

  const rows: TestRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const language = normalizeLanguage(cols[langIdx] ?? "");
    const sentence = (cols[sentIdx] ?? "").trim();
    if (!language || !sentence) continue;

    rows.push({
      id: (cols[idIdx] ?? `ROW-${i}`).trim(),
      category: (cols[catIdx] ?? "general").trim(),
      language,
      sentence,
      expectedReading: (cols[expIdx] ?? "").trim() || sentence,
      whatItTests: (cols[testsIdx] ?? "").trim(),
    });
  }
  return rows;
}

function getWavDurationSeconds(wav: Buffer): number {
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF") {
    return 0;
  }
  const byteRate = wav.readUInt32LE(28);
  if (!byteRate) return 0;

  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString("ascii", offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    if (chunkId === "data") {
      return chunkSize / byteRate;
    }
    offset += 8 + chunkSize;
  }
  return (wav.length - 44) / byteRate;
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg =
    args.find((a) => a.startsWith("--file="))?.split("=")[1] ??
    "data/api40-test .csv";
  const limitRaw = args.find((a) => a.startsWith("--limit="))?.split("=")[1];
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const bothModels = args.includes("--both-models");
  const skipSaaras = args.includes("--skip-saaras");
  const dryRun = args.includes("--dry-run");
  const saveLocal = args.includes("--save-local");

  const fullPath = resolve(process.cwd(), fileArg);
  const allRows = parseTestCsv(fullPath);
  const rows = limit ? allRows.slice(0, limit) : allRows;
  const variants: VoiceModelKey[] = bothModels
    ? ["v4_pro", "v4_flash"]
    : ["v4_flash"];

  const totalCharsPerPass = rows.reduce((sum, r) => sum + r.sentence.length, 0);
  const totalTtsCharsPlanned = totalCharsPerPass * variants.length;

  console.log(`File: ${fileArg}`);
  console.log(`Rows: ${rows.length} | Variants: ${variants.join(", ")} | Saaras: ${skipSaaras ? "OFF" : "ON"}`);
  console.log(`Characters per pass: ${totalCharsPerPass} | Planned TTS chars: ${totalTtsCharsPlanned}`);

  if (dryRun) {
    const estTtsInr = (totalTtsCharsPlanned / 1000) * 2.0;
    const estAudioMinutes = (rows.length * 4 * variants.length) / 60; // ~4s avg clip estimate
    const estSttInr = skipSaaras ? 0 : estAudioMinutes * 0.49;
    console.log(
      `Dry-run estimate (PAYG): TTS ~₹${estTtsInr.toFixed(2)} (@ ₹2/1k chars v4-flash) + Saaras ~₹${estSttInr.toFixed(2)} (~${estAudioMinutes.toFixed(1)} min @ ₹0.49/min) = ~₹${(estTtsInr + estSttInr).toFixed(2)}`,
    );
    return;
  }

  if (!process.env.SARVAM_API_KEY) {
    throw new Error(
      "Missing SARVAM_API_KEY. Add it to e:\\parak\\parakh\\.env.local (or set $env:SARVAM_API_KEY) before running live.",
    );
  }

  const outDir = resolve(process.cwd(), "tmp-test-audio");
  if (saveLocal) mkdirSync(outDir, { recursive: true });

  let actualTtsChars = 0;
  let actualAudioSeconds = 0;
  let ttsCalls = 0;
  let sttCalls = 0;
  let flaggedCount = 0;
  const results: unknown[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (const variant of variants) {
      try {
        const { audioBuffer, speaker } = await synthesizeSpeech({
          text: row.sentence,
          language: row.language,
          variant,
        });
        ttsCalls++;
        actualTtsChars += row.sentence.length;

        const durationSec = getWavDurationSeconds(audioBuffer);
        actualAudioSeconds += durationSec;

        if (saveLocal) {
          writeFileSync(
            resolve(outDir, `${row.id}-${variant}.wav`),
            audioBuffer,
          );
        }

        let transcript = "";
        let flagged = false;
        let similarity = 1;

        if (!skipSaaras) {
          const stt = await checkWithSaaras({
            audioBuffer,
            language: row.language,
            originalText: row.sentence,
            alternateText: row.expectedReading,
          });
          sttCalls++;
          transcript = stt.transcript;
          flagged = stt.flagged;
          similarity = stt.similarity;
          if (flagged) flaggedCount++;
        }

        results.push({
          id: row.id,
          language: row.language,
          variant,
          speaker,
          chars: row.sentence.length,
          durationSec: Number(durationSec.toFixed(2)),
          flagged,
          similarity,
          sentence: row.sentence,
          expectedReading: row.expectedReading,
          saarasTranscript: transcript,
        });

        console.log(
          `[${i + 1}/${rows.length}] ${row.id} (${variant}) · ${row.sentence.length} chars · ${durationSec.toFixed(1)}s${skipSaaras ? "" : ` · sim=${similarity} ${flagged ? "FLAGGED" : "ok"}`}`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[${i + 1}/${rows.length}] ${row.id} (${variant}) ERROR: ${msg}`);
        results.push({
          id: row.id,
          language: row.language,
          variant,
          error: msg,
        });
      }
    }
  }

  const actualAudioMinutes = actualAudioSeconds / 60;
  const estTtsInr = (actualTtsChars / 1000) * 2.0;
  const estSttInr = skipSaaras ? 0 : actualAudioMinutes * 0.49;

  const summary = {
    rowsProcessed: rows.length,
    variants,
    ttsCalls,
    sttCalls,
    actualTtsChars,
    actualAudioSeconds: Number(actualAudioSeconds.toFixed(2)),
    actualAudioMinutes: Number(actualAudioMinutes.toFixed(2)),
    flaggedCount,
    estimatedPaygInr: {
      ttsFlashRate: Number(estTtsInr.toFixed(2)),
      saarasRate: Number(estSttInr.toFixed(2)),
      total: Number((estTtsInr + estSttInr).toFixed(2)),
    },
    results,
  };

  writeFileSync(
    resolve(process.cwd(), "credit-test-results.json"),
    JSON.stringify(summary, null, 2),
    "utf8",
  );

  console.log("\n=== Credit & Audio Summary ===");
  console.log(`TTS calls: ${ttsCalls} | Total chars: ${actualTtsChars}`);
  console.log(`STT calls: ${sttCalls} | Total audio: ${actualAudioSeconds.toFixed(1)}s (${actualAudioMinutes.toFixed(2)} min)`);
  console.log(`Saaras flagged: ${flaggedCount}/${sttCalls}`);
  console.log(`Estimated PAYG spend: ~₹${summary.estimatedPaygInr.total.toFixed(2)} (check Sarvam Dashboard for exact credit delta)`);
  console.log("Saved full details to credit-test-results.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
