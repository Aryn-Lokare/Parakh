import type { LanguageKey } from "./types";

export interface TrapRecipe {
  id: string;
  label: string;
  language: "auto" | LanguageKey;
  sentence: string;
}

export const TRAP_RECIPES: TrapRecipe[] = [
  {
    id: "currency",
    label: "Currency ₹",
    language: "auto",
    sentence: "Account se ₹1,25,000 debit ho gaye.",
  },
  {
    id: "date_time",
    label: "Date and time",
    language: "auto",
    sentence: "आपली बैठक 05/03/26 ला 4:45 वाजता होईल.",
  },
  {
    id: "otp",
    label: "Code-mix OTP",
    language: "auto",
    sentence: "Tumcha OTP 0092 aahe, konala sangu naka.",
  },
  {
    id: "abbr",
    label: "Abbreviation",
    language: "auto",
    sentence: "Mera IFSC code SBIN0001234 aur KYC pending hai.",
  },
];

const CURRENCY_RE = /(?:₹|rs\.?|inr|\$|रुपय|रुपये|लाख|करोड़|हजार)/i;
const DATE_TIME_RE =
  /(?:\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b|\b\d{1,2}:\d{2}\b|\b(?:am|pm)\b|बजे|वाजता)/i;
const DIGITS_RE = /(?:\d[\d,./:-]*\d|[\u0966-\u096F]{2,}|°[CF]|\bkm\/h\b)/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_WORD_RE = /\b[a-zA-Z]{2,}\b/;
const ABBR_RE = /\b(?:IFSC|KYC|OTP|PIN|GST|UPI|PAN|EMI|ATM|URL)\b/;

export function analyzeTrapIngredients(text: string): {
  traits: string[];
  tier: "Starter" | "Good trap" | "Strong trap";
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { traits: [], tier: "Starter" };
  }

  const traits: string[] = [];
  if (CURRENCY_RE.test(trimmed)) traits.push("Currency");
  if (DATE_TIME_RE.test(trimmed)) traits.push("Date or time");
  if (DIGITS_RE.test(trimmed)) traits.push("Digits");
  if (ABBR_RE.test(trimmed)) traits.push("Abbreviation");
  if (DEVANAGARI_RE.test(trimmed) && LATIN_WORD_RE.test(trimmed)) {
    traits.push("Code-mix");
  }

  const tier =
    traits.length >= 2
      ? "Strong trap"
      : traits.length === 1
        ? "Good trap"
        : "Starter";

  return { traits, tier };
}
