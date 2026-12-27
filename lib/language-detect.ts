import type { LanguageKey } from "./types";

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_WORD_RE = /\b[a-zA-Z]{2,}\b/;
const MARATHI_CHAR_RE = /[ळऱ]/;

const MARATHI_DEVANAGARI_WORDS = [
  "आहे",
  "आहेत",
  "नाही",
  "तुमचा",
  "तुमची",
  "तुमचे",
  "आपली",
  "आपला",
  "आपले",
  "झाला",
  "झाली",
  "झाले",
  "केला",
  "केली",
  "केले",
  "होईल",
  "मला",
  "तुला",
  "माझा",
  "माझी",
  "माझे",
  "पण",
  "मध्ये",
  "म्हणजे",
  "ठेव",
  "येईल",
  "नको",
  "पर्यंत",
  "ला",
];

const MARATHI_LATIN_RE =
  /\b(aahe|ahe|zala|zhala|zhali|kela|keli|tumcha|tumchi|tumche|aapli|aapla|nako|pan|mhanje|mala|tula|majha|mazha|udya|kasa|kashi|kase|paryant|jataana|visru|sangu|thevla|var|la|madhe|bhau|kaay|kay)\b/i;

const HINDI_LATIN_RE =
  /\b(hai|hain|nahi|nahin|kya|kaise|kaisa|ho|hoga|gaya|gaye|gayi|mera|meri|mere|tumhara|aapka|karo|karna|chahiye|raha|rahi|bhoolna|kal|aaj|baje|mein|se|ko|ka|ki|ke|mat|bhi|bina)\b/i;

/**
 * Fast local fallback & live preview heuristic across Hindi, Marathi, Hinglish, and Marathi-English.
 */
export function detectLanguageLocally(
  text: string,
  bcp47Hint?: string | null,
): LanguageKey {
  const trimmed = text.trim();
  const hasDevanagari = DEVANAGARI_RE.test(trimmed);
  const hasLatin = LATIN_WORD_RE.test(trimmed);

  const isMarathiDevanagari =
    MARATHI_CHAR_RE.test(trimmed) ||
    MARATHI_DEVANAGARI_WORDS.some((w) => trimmed.includes(w));

  const isMarathiLatin = MARATHI_LATIN_RE.test(trimmed);
  const isHindiLatin = HINDI_LATIN_RE.test(trimmed);

  const hintIsMarathi = bcp47Hint === "mr-IN";
  const hintIsHindi = bcp47Hint === "hi-IN";

  if (hasDevanagari && hasLatin) {
    if (hintIsMarathi || isMarathiDevanagari || isMarathiLatin) {
      return "marathi_english";
    }
    return "hinglish";
  }

  if (hasDevanagari) {
    if (isMarathiDevanagari) return "marathi";
    if (hintIsMarathi) return "marathi";
    return "hindi";
  }

  // Romanized / Latin-script Indic or mixed English
  if (hintIsMarathi || (isMarathiLatin && !isHindiLatin)) {
    return "marathi_english";
  }
  if (hintIsHindi || isHindiLatin) {
    return "hinglish";
  }

  return hintIsMarathi ? "marathi_english" : "hinglish";
}

export function inferLanguageFromSarvamStt(
  transcript: string,
  detectedLanguageCode?: string | null,
): LanguageKey {
  return detectLanguageLocally(transcript, detectedLanguageCode);
}
