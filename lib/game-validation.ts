export const MIN_SENTENCE_WORDS = 3;
export const MAX_SENTENCE_CHARS = 150;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_PROTOCOL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const DOMAIN_RE =
  /\b[a-z0-9-]{2,}\.(?:com|in|org|net|co\.in|edu|gov|io|ai|app|me|xyz|info)\b(?:\/\S*)?/i;
const PAN_ID_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/i;

/**
 * Strips allowed numeric patterns (dates, times, currency amounts, comma-formatted prices)
 * so phone and long ID number detection never rejects prices or dates.
 */
function stripAllowedNumbers(input: string): string {
  return input
    // Currency amounts like ₹1,25,000 / ₹150000 / Rs. 500000 / INR 25000
    .replace(/(?:₹|rs\.?|inr|\$)\s*[\d,]+(?:\.\d+)?/gi, " ")
    // Dates like 05/03/26, 2026-12-27, 15.08.1947
    .replace(/\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b/g, " ")
    // Comma-formatted prices/quantities like 1,25,000 or 10,000.50
    .replace(/\b\d{1,3}(?:,\d{2,3})+(?:\.\d+)?\b/g, " ");
}

function containsPhoneOrIdNumber(input: string): boolean {
  if (PAN_ID_RE.test(input)) return true;

  const scrubbed = stripAllowedNumbers(input);

  // Explicit +country code followed by 7+ digits
  if (/\+\d[\d\s-]{6,}\d/.test(scrubbed)) return true;

  // Sequences of digits (allowing spaces/hyphens inside phone or Aadhaar numbers)
  const digitRuns = scrubbed.match(/\d[\d\s-]{5,}\d/g) ?? [];
  for (const run of digitRuns) {
    const digitsOnly = run.replace(/\D/g, "");
    // Allow 4-digit OTPs/years/PIN-short numbers; block 8+ digit phone or 12-digit ID numbers
    if (digitsOnly.length >= 8) {
      return true;
    }
  }

  return false;
}

/**
 * Normalizes a sentence for duplicate checking across case, whitespace, and punctuation.
 */
export function normalizeSentenceForDedup(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateSentenceInput(rawText: string):
  | { ok: true; text: string }
  | { ok: false; error: string } {
  const text = rawText.trim().replace(/\s+/g, " ");
  if (!text) {
    return { ok: false, error: "Type a sentence first." };
  }
  if (text.length > MAX_SENTENCE_CHARS) {
    return {
      ok: false,
      error: `Keep your sentence under ${MAX_SENTENCE_CHARS} characters (currently ${text.length}).`,
    };
  }
  const words = countWords(text);
  if (words < MIN_SENTENCE_WORDS) {
    return {
      ok: false,
      error: `Write at least ${MIN_SENTENCE_WORDS} words so the voice has enough context.`,
    };
  }
  if (EMAIL_RE.test(text)) {
    return {
      ok: false,
      error: "Do not include email addresses in your sentence.",
    };
  }
  if (URL_PROTOCOL_RE.test(text) || DOMAIN_RE.test(text)) {
    return {
      ok: false,
      error: "Do not include links or website URLs in your sentence.",
    };
  }
  if (containsPhoneOrIdNumber(text)) {
    return {
      ok: false,
      error:
        "Do not include phone numbers or personal ID numbers. Prices and dates are allowed.",
    };
  }
  return { ok: true, text };
}
