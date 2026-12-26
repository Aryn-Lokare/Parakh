export const MIN_SENTENCE_WORDS = 3;
export const MAX_SENTENCE_CHARS = 150;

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

export function validateSentenceInput(rawText: string): {
  ok: true;
  text: string;
} | {
  ok: false;
  error: string;
} {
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
  return { ok: true, text };
}
