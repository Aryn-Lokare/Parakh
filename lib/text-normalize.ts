const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

// Direct number words (0-99) across English, Hindi, and Marathi (Devanagari + common Romanized)
const NUMBER_WORDS: Record<string, number> = {
  // 0-19 English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,

  // Hindi & Marathi digits / common words (Devanagari)
  "शून्य": 0, "शुन्य": 0, "सिफर": 0,
  "एक": 1, "दोन": 2, "दो": 2, "तीन": 3, "चार": 4, "पाच": 5, "पाँच": 5, "पांच": 5,
  "सहा": 6, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नऊ": 9, "नौ": 9,
  "दहा": 10, "दस": 10, "अकरा": 11, "ग्यारह": 11, "बारा": 12, "बारह": 12,
  "तेरा": 13, "तेरह": 13, "चौदा": 14, "चौदह": 14, "पंधरा": 15, "पंद्रह": 15,
  "सोळा": 16, "सोलह": 16, "सतरा": 17, "सत्रह": 17, "अठरा": 18, "अठारह": 18,
  "एकोणीस": 19, "उन्नीस": 19, "वीस": 20, "बीस": 20,
  "पंचवीस": 25, "पच्चीस": 25, "सव्वीस": 26, "छब्बीस": 26, "सत्तावीस": 27, "सत्ताईस": 27,
  "तीस": 30, "सदतीस": 37, "सैंतीस": 37, "चाळीस": 40, "चालीस": 40,
  "पंचेचाळीस": 45, "पैंतालीस": 45, "एकोणपन्नास": 49, "उनचास": 49, "पन्नास": 50, "पचास": 50,
  "साठ": 60, "सत्तर": 70, "ऐंशी": 80, "अस्सी": 80, "चौऱ्याऐंशी": 84, "नव्वद": 90, "नब्बे": 90,

  // Common Romanized Hindi/Marathi numbers
  shunya: 0, ek: 1, don: 2, do: 2, teen: 3, char: 4, paach: 5, panch: 5,
  saha: 6, chhe: 6, saat: 7, aath: 8, nau: 9, daha: 10, das: 10,
  bara: 12, barah: 12, pandhra: 15, chhabbees: 26, sattavis: 27,
  chalis: 40, saintees: 37, pachaas: 50,

  // Multipliers handled specially below, listed here for reference clarity
};

const MULTIPLIER_WORDS: Record<string, number> = {
  hundred: 100,
  "सौ": 100,
  "शंभर": 100,
  "शे": 100,
  sau: 100,
  thousand: 1000,
  "हजार": 1000,
  "हज़ार": 1000,
  hazaar: 1000,
  hazar: 1000,
  lakh: 100000,
  lac: 100000,
  "लाख": 100000,
  crore: 10000000,
  koti: 10000000,
  "करोड़": 10000000,
  "कोटी": 10000000,
};

export function toAsciiDigits(text: string): string {
  return text.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

/**
 * Collapses adjacent spoken number tokens into canonical digit strings.
 * Example: "एक हजार नऊशे चौऱ्याऐंशी" -> "1984", "nine zero five seven" -> "9 0 5 7" -> "9057".
 */
function collapseNumberWords(tokens: string[]): string[] {
  const out: string[] = [];
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i];
    const isNum = tok in NUMBER_WORDS;
    const isMult = tok in MULTIPLIER_WORDS;

    if (!isNum && !isMult && !/^\d+$/.test(tok)) {
      out.push(tok);
      i++;
      continue;
    }

    // Consume a run of numeric / multiplier tokens
    let total = 0;
    let current = 0;
    let consumedCompound = false;
    let singleDigitRun: string[] = [];
    let j = i;

    const flushCompound = () => {
      if (consumedCompound) {
        out.push(String(total + current));
        total = 0;
        current = 0;
        consumedCompound = false;
      }
    };

    while (j < tokens.length) {
      const t = tokens[j];
      if (t in NUMBER_WORDS) {
        const val = NUMBER_WORDS[t];
        // Handle single-digit sequences like "nine zero five seven"
        if (val >= 0 && val <= 9 && !consumedCompound && current === 0) {
          const next = tokens[j + 1];
          if (next && next in MULTIPLIER_WORDS) {
            current += val;
            consumedCompound = true;
          } else {
            singleDigitRun.push(String(val));
          }
        } else {
          if (singleDigitRun.length > 0) {
            out.push(singleDigitRun.join(""));
            singleDigitRun = [];
          }
          current += val;
          consumedCompound = true;
        }
        j++;
        continue;
      }

      if (t in MULTIPLIER_WORDS) {
        if (singleDigitRun.length > 0) {
          current = Number(singleDigitRun.join(""));
          singleDigitRun = [];
        }
        const mult = MULTIPLIER_WORDS[t];
        if (current === 0) current = 1;
        if (mult === 100) {
          current *= 100;
        } else {
          total += current * mult;
          current = 0;
        }
        consumedCompound = true;
        j++;
        continue;
      }

      // Handle Marathi compound hundreds like "नऊशे" (900)
      const sheMatch = t.match(/^(.+)(?:शे)$/);
      if (sheMatch && sheMatch[1] in NUMBER_WORDS) {
        if (singleDigitRun.length > 0) {
          out.push(singleDigitRun.join(""));
          singleDigitRun = [];
        }
        current += NUMBER_WORDS[sheMatch[1]] * 100;
        consumedCompound = true;
        j++;
        continue;
      }

      break;
    }

    if (singleDigitRun.length > 0) {
      out.push(singleDigitRun.join(""));
    }
    flushCompound();

    if (j === i) {
      out.push(tok);
      i++;
    } else {
      i = j;
    }
  }

  return out;
}

/**
 * Normalizes numbers, Indian/Western commas, ₹ / currency words, dates, times,
 * and punctuation into a single canonical form on both sides before scoring.
 */
export function normalizeForCompare(input: string): string {
  let s = toAsciiDigits(input).toLowerCase();

  // Strip commas inside numbers: 1,25,000 -> 125000
  s = s.replace(/(\d),(?=\d)/g, "$1");

  // Normalize 4-digit year in dates like 05/03/2026 or 15-06-2026 -> 05 03 26
  s = s.replace(/\b(\d{1,2})[/-](\d{1,2})[/-](?:20)(\d{2})\b/g, "$1 $2 $3");

  // Normalize spoken time connectors: "2 वाजून 30 मिनिटे" / "4 बजकर 45 मिनट" -> "2 30"
  s = s.replace(
    /(\d+)\s*(?:वाजून|बजकर)\s*(\d+)\s*(?:मिनिटे|मिनट|minutes?|mins?)?/g,
    "$1 $2",
  );

  // Normalize units like km/hr <-> km/h
  s = s.replace(/\bkm\s*\/\s*hr\b/g, "km h");
  s = s.replace(/\bkm\s*\/\s*h\b/g, "km h");

  // Normalize ₹ and currency words before or after numbers into "<num> rs"
  s = s.replace(/₹\s*(\d+(?:\.\d+)?)/g, " $1 rs ");
  s = s.replace(
    /\b(?:rs\.?|inr)\s*(\d+(?:\.\d+)?)/g,
    " $1 rs ",
  );
  s = s.replace(
    /(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|inr|rupees?|rupaye|rupaya|रुपये|रुपए|रुपया|रुपीज|रुपीस|रुपी)(?=$|\s|[\p{P}\p{S}])/gu,
    " $1 rs ",
  );
  // Any remaining standalone ₹ or currency words -> rs
  s = s.replace(/₹/g, " rs ");
  s = s.replace(
    /(?:^|\s)(?:rs\.?|inr|rupees?|rupaye|rupaya|रुपये|रुपए|रुपया|रुपीज|रुपीस|रुपी)(?=$|\s|[\p{P}\p{S}])/gu,
    " rs ",
  );

  // Strip remaining punctuation and symbols
  s = s.replace(/[\p{P}\p{S}]/gu, " ");

  // Separate joined digits and words (e.g. "24x7" -> "24 x 7", "37c" -> "37 c")
  s = s.replace(/(\d)([a-z\u0900-\u097f])/gu, "$1 $2");
  s = s.replace(/([a-z\u0900-\u097f])(\d)/gu, "$1 $2");

  const rawTokens = s.split(/\s+/).filter(Boolean);
  const normalizedTokens = collapseNumberWords(rawTokens);

  // Ensure canonical "<num> rs" order even if "rs <num>" remained
  for (let i = 0; i < normalizedTokens.length - 1; i++) {
    if (normalizedTokens[i] === "rs" && /^\d+(?:\.\d+)?$/.test(normalizedTokens[i + 1])) {
      normalizedTokens[i] = normalizedTokens[i + 1];
      normalizedTokens[i + 1] = "rs";
    }
  }

  return normalizedTokens.join(" ").trim();
}
