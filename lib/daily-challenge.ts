import type { LanguageKey } from "./types";

export interface DailyChallenge {
  date: string;
  title: string;
  prompt: string;
  suggestedLanguage: LanguageKey;
  exampleSentence: string;
}

const DAILY_CHALLENGES: Omit<DailyChallenge, "date">[] = [
  {
    title: "Currency & Lakh-Crore Tricky Numbers",
    prompt: "Include an Indian rupee amount with commas or decimals to see if the voice reads digits accurately.",
    suggestedLanguage: "hinglish",
    exampleSentence: "Account se ₹1,25,000.50 debit ho gaye.",
  },
  {
    title: "Dates, Slashes & Timestamps",
    prompt: "Test a date like 05/03/26 or a 24-hour time like 14:30 in a natural sentence.",
    suggestedLanguage: "marathi",
    exampleSentence: "आपली बैठक 05/03/26 ला 14:30 वाजता होईल.",
  },
  {
    title: "Acronyms & Code-Mixing",
    prompt: "Mix English acronyms like OTP, UPI, GST, or KYC into Hindi or Marathi.",
    suggestedLanguage: "marathi_english",
    exampleSentence: "Tumcha KYC ani OTP 0092 verify zala aahe.",
  },
  {
    title: "Abbreviations & Titles",
    prompt: "Use Dr., Prof., km, or Rs. alongside Hindi or Marathi words.",
    suggestedLanguage: "hindi",
    exampleSentence: "डॉ. वर्मा का क्लिनिक 12.5 किमी दूर है।",
  },
  {
    title: "Tongue-Twisters & Fast Consonants",
    prompt: "Try tricky retroflex sounds or repeated syllables that often slur.",
    suggestedLanguage: "marathi",
    exampleSentence: "काकांनी काकींच्या कपाटातून काचेची करंडी काढली.",
  },
  {
    title: "Urgent Tone & Exclamation",
    prompt: "Write a surprised or urgent customer-support style sentence with punctuation.",
    suggestedLanguage: "hindi",
    exampleSentence: "अरे! मेरा ₹4,999 का ऑर्डर अभी तक क्यों नहीं पहुँचा?",
  },
];

export function getTodayDailyChallenge(now = new Date()): DailyChallenge {
  // Use IST date (UTC+5:30) so challenges turn over at midnight India time
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const istDate = new Date(istMs).toISOString().slice(0, 10);
  const dayNumber = Math.floor(istMs / (24 * 60 * 60 * 1000));
  const item = DAILY_CHALLENGES[Math.abs(dayNumber) % DAILY_CHALLENGES.length];
  return {
    date: istDate,
    ...item,
  };
}
