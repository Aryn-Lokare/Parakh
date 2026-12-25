import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { LanguageKey } from "./types";

let cachedMap: Map<string, string> | null = null;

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

function normalizeLanguage(raw: string): LanguageKey | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (cleaned === "mr") return "marathi";
  if (cleaned === "hi") return "hindi";
  if (
    cleaned === "marathi" ||
    cleaned === "hindi" ||
    cleaned === "hinglish" ||
    cleaned === "marathi_english"
  ) {
    return cleaned;
  }
  return null;
}

/**
 * Builds a cached (language::text -> category) lookup from CSV files in data/
 * so existing DB rows show their category even before a DB backfill runs.
 */
export function getCsvCategoryMap(): Map<string, string> {
  if (cachedMap) return cachedMap;

  const map = new Map<string, string>();
  const dataDir = resolve(process.cwd(), "data");
  if (!existsSync(dataDir)) {
    cachedMap = map;
    return map;
  }

  for (const file of readdirSync(dataDir)) {
    if (!file.toLowerCase().endsWith(".csv")) continue;
    try {
      const content = readFileSync(join(dataDir, file), "utf8").replace(
        /^\uFEFF/,
        "",
      );
      const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) continue;

      const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
      const catIdx = header.indexOf("category");
      const langIdx = header.findIndex((h) => h === "language" || h === "lang");
      const textIdx = header.findIndex(
        (h) => h === "sentence" || h === "text" || h === "prompt",
      );
      if (catIdx === -1 || langIdx === -1 || textIdx === -1) continue;

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const lang = normalizeLanguage(cols[langIdx] ?? "");
        const text = (cols[textIdx] ?? "").trim();
        const category = (cols[catIdx] ?? "").trim().toLowerCase();
        if (lang && text && category) {
          map.set(`${lang}::${text}`, category);
        }
      }
    } catch {
      // Ignore malformed local files
    }
  }

  cachedMap = map;
  return map;
}
