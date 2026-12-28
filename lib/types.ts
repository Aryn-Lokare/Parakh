export type LanguageKey = "marathi" | "hindi" | "hinglish" | "marathi_english";

export const VOTES_PER_BONUS_SHOT = 4;

export type VoiceModelKey = "v4_pro" | "v4_flash";

export type VotePreference = "a_better" | "b_better" | "no_difference";

export type VisitorVerdict = "correct" | "wrong";

export type WrongReasonKey = "number" | "name" | "pronunciation" | "unfair";

export interface LanguageOption {
  key: LanguageKey;
  label: string;
  shortLabel: string;
  bcp47: "mr-IN" | "hi-IN";
}

export const LANGUAGES: LanguageOption[] = [
  { key: "hindi", label: "Hindi", shortLabel: "HI", bcp47: "hi-IN" },
  { key: "marathi", label: "Marathi", shortLabel: "MR", bcp47: "mr-IN" },
  { key: "hinglish", label: "Hinglish", shortLabel: "HI-EN", bcp47: "hi-IN" },
  {
    key: "marathi_english",
    label: "Marathi - English (Mix)",
    shortLabel: "MR-EN",
    bcp47: "mr-IN",
  },
];

export const LANGUAGE_LABELS: Record<LanguageKey, string> = {
  marathi: "Marathi",
  hindi: "Hindi",
  hinglish: "Hinglish",
  marathi_english: "Marathi - English (Mix)",
};

export const MODEL_LABELS: Record<VoiceModelKey, string> = {
  v4_pro: "v4 Pro",
  v4_flash: "v4 Flash",
};

export interface BlindClip {
  id: string;
  url: string;
  saarasFlagged: boolean;
  saarasTranscript: string | null;
}

export interface BlindBallot {
  ballotType?: "pair" | "single";
  source?: "csv" | "user" | "visitor";
  sentenceId: string;
  text: string;
  language: LanguageKey;
  category?: string;
  authorNickname?: string | null;
  clipA: BlindClip;
  clipB: BlindClip | null;
  remainingCount: number;
  totalRows: number;
  alreadyVoted?: boolean;
}

export type LanguageFilterKey = "auto" | "my" | "all" | LanguageKey;

export type LanguageCounts = Record<
  "all" | LanguageKey,
  number
> & { my?: number };

export interface BallotFeedResponse {
  configured: boolean;
  feedMode?: "visitor" | "csv_fallback";
  items: BlindBallot[];
  counts: LanguageCounts;
  activeFilter?: "my" | "all" | LanguageKey;
  playerLanguages?: LanguageKey[];
  playerTotalVotes?: number;
  playerVotesTowardNextShot?: number;
  playerShots?: number;
  page: number;
  pageSize: number;
  totalMatching: number;
  totalPages: number;
}

export interface VotePayload {
  ballotType?: "pair" | "single";
  sentenceId: string;
  clipAId: string;
  clipBId?: string | null;
  preference?: VotePreference;
  verdict?: VisitorVerdict;
  wrongReason?: WrongReasonKey | null;
  aWrong?: boolean;
  bWrong?: boolean;
  aWrongTone?: boolean;
  bWrongTone?: boolean;
  reason?: string;
  sessionId: string;
  playedBoth: boolean;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  confirmedTrips: number;
  pendingCount: number;
  submissionsCount: number;
  votesCast?: number;
  rankTitle?: string;
  isCurrentPlayer?: boolean;
}

export interface LeaderboardResponse {
  configured: boolean;
  migrationNeeded?: boolean;
  entries: LeaderboardEntry[];
  judgeEntries?: LeaderboardEntry[];
  currentPlayer: LeaderboardEntry | null;
}

export interface LanguageReportRow {
  language: LanguageKey;
  sentences_checked: number;
  saaras_flagged_sentences: number;
  total_votes: number;
  v4_pro_wins: number;
  v4_flash_wins: number;
  no_difference: number;
}

export interface ConfirmedFailure {
  clip_id: string;
  sentence_text: string;
  language: LanguageKey;
  model: VoiceModelKey;
  audio_path: string;
  audio_url: string;
  wrong_count: number;
  total_judgements: number;
}

export interface VisitorTripSummary {
  clip_id: string;
  sentence_text: string;
  language: LanguageKey;
  audio_path: string;
  audio_url: string;
  wrong_count: number;
  total_judgements: number;
}

export interface VisitorWrongReasonRow {
  reason: string;
  count: number;
}

export interface VisitorReportSummary {
  totals: {
    sentences_submitted: number;
    public_sentences: number;
    review_or_hidden: number;
    daily_challenge_count: number;
    total_votes: number;
    unique_voters: number;
    confirmed_trips: number;
  };
  wrong_reasons: VisitorWrongReasonRow[];
  top_trips: VisitorTripSummary[];
}

export interface ReportSummary {
  totals: {
    sentences_checked: number;
    saaras_flagged: number;
    total_votes: number;
    unique_listeners: number;
    v4_pro_wins: number;
    v4_flash_wins: number;
    no_difference: number;
    confirmed_failures: number;
  };
  by_language: LanguageReportRow[];
  top_failures: ConfirmedFailure[];
  visitor?: VisitorReportSummary;
}
