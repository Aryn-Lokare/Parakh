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

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

export function isValidSessionId(value?: string | null): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length >= 8 && trimmed.length <= 128;
}

const INVISIBLE_OR_CONTROL_RE =
  /[\u0000-\u001F\u007F\u200B-\u200D\u202A-\u202E\uFEFF]/;
const NICKNAME_SHAPE_RE =
  /^[\p{L}\p{N}](?:[\p{L}\p{N}\p{M} ._'-]*[\p{L}\p{N}\p{M}])?$/u;
const REPEATED_CHAR_RE = /(.)\1{2,}/u;
const KEYBOARD_SPAM_SET = new Set([
  "asdf",
  "asdfg",
  "asdfgh",
  "qwerty",
  "qwert",
  "zxcv",
  "zxcvb",
  "1234",
  "12345",
  "123456",
]);
const RESERVED_NICKNAMES = new Set([
  "player",
  "admin",
  "administrator",
  "mod",
  "moderator",
  "system",
  "support",
  "official",
  "staff",
  "judge",
  "sarvam",
  "parakh",
  "yzon",
  "guest",
  "anonymous",
  "anon",
  "null",
  "undefined",
  "unknown",
]);

function normalizeForReservedCheck(input: string): string {
  return input
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/[^a-z\p{L}]/gu, "");
}

export function validateNickname(rawNickname: string):
  | { ok: true; nickname: string }
  | { ok: false; error: string } {
  if (INVISIBLE_OR_CONTROL_RE.test(rawNickname)) {
    return {
      ok: false,
      error: "Remove invisible or control characters from your nickname.",
    };
  }

  const nickname = rawNickname.trim().replace(/\s+/g, " ");
  if (nickname.length < 2 || nickname.length > 20) {
    return {
      ok: false,
      error: "Nickname must be between 2 and 20 characters.",
    };
  }

  if (
    EMAIL_RE.test(nickname) ||
    URL_PROTOCOL_RE.test(nickname) ||
    DOMAIN_RE.test(nickname) ||
    /@/.test(nickname) ||
    /\+?\d[\d\s-]{5,}\d/.test(nickname)
  ) {
    return {
      ok: false,
      error: "Keep links, emails, and phone numbers out of your nickname.",
    };
  }

  if (!NICKNAME_SHAPE_RE.test(nickname)) {
    return {
      ok: false,
      error:
        "Start and end with a letter or number, using only letters, numbers, spaces, dots, hyphens, or underscores.",
    };
  }

  const letterCount = (nickname.match(/\p{L}/gu) ?? []).length;
  if (letterCount < 2) {
    return {
      ok: false,
      error: "Include at least 2 letters in your nickname.",
    };
  }

  const compact = nickname.replace(/[\s._'-]+/g, "").toLowerCase();
  if (REPEATED_CHAR_RE.test(compact)) {
    return {
      ok: false,
      error: "Avoid repeating the same character three or more times.",
    };
  }

  const uniqueChars = new Set([...compact]).size;
  if (uniqueChars < 2 || (compact.length >= 5 && uniqueChars < 3)) {
    return {
      ok: false,
      error: "Use a more varied nickname instead of repeated letters.",
    };
  }

  if (KEYBOARD_SPAM_SET.has(compact)) {
    return {
      ok: false,
      error: "Choose a real nickname instead of keyboard sequences.",
    };
  }

  const reservedKey = normalizeForReservedCheck(nickname);
  if (RESERVED_NICKNAMES.has(reservedKey)) {
    return {
      ok: false,
      error: "That nickname is reserved. Please choose another one.",
    };
  }

  return { ok: true, nickname };
}
