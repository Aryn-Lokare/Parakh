"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ShotProgressPips } from "@/components/ShotProgressPips";
import type { DailyChallenge } from "@/lib/daily-challenge";
import {
  countWords,
  MAX_SENTENCE_CHARS,
  validateNickname,
} from "@/lib/game-validation";
import { detectLanguageLocally } from "@/lib/language-detect";
import { playBonusChime, playVoteTick } from "@/lib/sound-cues";
import {
  analyzeTrapIngredients,
  TRAP_RECIPES,
  type TrapRecipe,
} from "@/lib/trap-analyzer";
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  VOTES_PER_BONUS_SHOT,
  type LanguageKey,
  type VisitorVerdict,
  type WrongReasonKey,
} from "@/lib/types";

type LanguageMode = "auto" | LanguageKey;

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  0?: BrowserSpeechRecognitionAlternative;
  isFinal: boolean;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface BrowserWindowWithSpeech extends Window {
  SpeechRecognition?: new () => BrowserSpeechRecognition;
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
}

interface SubmissionResult {
  sentenceId: string;
  clipId?: string | null;
  isApprovedForVoting?: boolean;
  text: string;
  language: LanguageKey;
  autoDetected?: boolean;
  status: string;
  outcome?: string;
  crowdTotal?: number;
  crowdWrong?: number;
  creatorVerdict?: string | null;
  isDailyChallenge?: boolean;
  audioUrl: string | null;
  duplicate?: boolean;
}

const WRONG_REASON_OPTIONS: { key: WrongReasonKey; label: string }[] = [
  { key: "number", label: "Number" },
  { key: "name", label: "Name" },
  { key: "pronunciation", label: "Pronunciation" },
  { key: "unfair", label: "Unfair sentence" },
];

const VOTER_SESSION_KEY = "parakh_voter_session";

function getOrCreateVoterSessionId(): string {
  try {
    const existing = window.localStorage.getItem(VOTER_SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VOTER_SESSION_KEY, created);
    return created;
  } catch {
    return `play-${Date.now()}`;
  }
}

const EXAMPLE_BY_LANG: Record<LanguageKey, string> = {
  hindi: "अरे, इसकी कीमत ₹1,250 कैसे हो गई?",
  marathi: "आपली बैठक 05/03/26 ला होईल.",
  hinglish: "Account se ₹1,25,000 debit ho gaye.",
  marathi_english: "Tumcha OTP 0092 aahe.",
};

const MAX_RECORD_SECONDS = 15;
const SELF_NOTES_KEY = "parakh_self_impressions";
const PLAY_DRAFT_KEY = "parakh_play_draft";

function saveDraftToSession(draftText: string) {
  try {
    const trimmed = draftText.trim();
    if (!trimmed || Object.values(EXAMPLE_BY_LANG).includes(trimmed)) {
      window.sessionStorage.removeItem(PLAY_DRAFT_KEY);
    } else {
      window.sessionStorage.setItem(PLAY_DRAFT_KEY, draftText);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export function TripTheVoiceGame() {
  const router = useRouter();
  const [language, setLanguage] = useState<LanguageMode>("auto");
  const [text, setText] = useState<string>(EXAMPLE_BY_LANG.hindi);
  const [spokenDetectedLang, setSpokenDetectedLang] =
    useState<LanguageKey | null>(null);
  const [shots, setShots] = useState<number>(5);
  const [votesTowardNextShot, setVotesTowardNextShot] = useState<number>(0);
  const [dailyCapReached, setDailyCapReached] = useState(false);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [loadingState, setLoadingState] = useState(true);

  // First-submit nickname prompt & player languages state
  const [needsNickname, setNeedsNickname] = useState(false);
  const [showNicknamePrompt, setShowNicknamePrompt] = useState(false);
  const [pendingNickname, setPendingNickname] = useState("");
  const [savingNickname, setSavingNickname] = useState(false);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [preferredLanguages, setPreferredLanguages] = useState<LanguageKey[]>([
    "hindi",
    "hinglish",
  ]);

  // Daily challenge state
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(
    null,
  );
  const [dailyDoneToday, setDailyDoneToday] = useState(false);
  const [isDailyChallenge, setIsDailyChallenge] = useState(false);

  // Speech input state
  const [micRecording, setMicRecording] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [liveHearingText, setLiveHearingText] = useState("");
  const [micBanner, setMicBanner] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const liveInFlightRef = useRef(false);
  const lastLiveSentAtRef = useRef(0);
  const lastSarvamLiveRef = useRef("");
  const activeLangRef = useRef<LanguageMode>(language);
  const routerRef = useRef(router);

  useEffect(() => {
    activeLangRef.current = language;
  }, [language]);

  // Submission & grid state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<SubmissionResult | null>(
    null,
  );
  const [latestClipFinished, setLatestClipFinished] = useState(false);
  const [latestVerdict, setLatestVerdict] = useState<VisitorVerdict | null>(
    null,
  );
  const [latestWrongReason, setLatestWrongReason] =
    useState<WrongReasonKey | null>(null);
  const [latestVoteNote, setLatestVoteNote] = useState("");
  const [submittingLatestVote, setSubmittingLatestVote] = useState(false);
  const [latestVoteSaved, setLatestVoteSaved] = useState(false);
  const [latestVoteError, setLatestVoteError] = useState<string | null>(null);
  const [recent, setRecent] = useState<SubmissionResult[]>([]);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [selfImpressions, setSelfImpressions] = useState<
    Record<string, "correct" | "wrong">
  >({});

  useEffect(() => {
    let active = true;
    fetch("/api/play/state", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!active) return;
        try {
          const saved = window.localStorage.getItem(SELF_NOTES_KEY);
          if (saved) {
            setSelfImpressions(
              JSON.parse(saved) as Record<string, "correct" | "wrong">,
            );
          }
        } catch {
          // Ignore storage error
        }
        if (json?.migrationNeeded) {
          setMigrationNeeded(true);
          return;
        }
        if (res.ok && json?.player) {
          setShots(json.player.shots);
          setVotesTowardNextShot(Number(json.player.votesTowardNextShot ?? 0));
          const done = Boolean(json.player.onboardingDone);
          if (!done) {
            routerRef.current.replace("/onboarding");
            return;
          }
          const missingNick =
            typeof json.player.needsNickname === "boolean"
              ? json.player.needsNickname
              : !json.player.nickname || json.player.nickname === "Player";
          setNeedsNickname(missingNick);
          const savedLangs = (json.player.languages ?? []) as LanguageKey[];
          let restoredDraft: string | null = null;
          try {
            const rawDraft = window.sessionStorage.getItem(PLAY_DRAFT_KEY);
            if (rawDraft && rawDraft.trim().length > 0) {
              restoredDraft = rawDraft;
            }
          } catch {
            // Ignore sessionStorage errors
          }
          if (savedLangs.length > 0) {
            setPreferredLanguages(savedLangs);
            setText(
              restoredDraft ??
                EXAMPLE_BY_LANG[savedLangs[0]] ??
                EXAMPLE_BY_LANG.hindi,
            );
          } else if (restoredDraft) {
            setText(restoredDraft);
          }
          setDailyCapReached(Boolean(json.dailyCapReached));
          setDailyChallenge(json.dailyChallenge ?? null);
          setDailyDoneToday(Boolean(json.dailyChallengeCompletedToday));
          setRecent(json.recentSubmissions ?? []);
        }
      })
      .catch(() => {
        // Keep default fallback state
      })
      .finally(() => {
        if (active) setLoadingState(false);
      });

    return () => {
      active = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors
        }
      }
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
    };
  }, []);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const handleLanguageChange = (nextLang: LanguageMode) => {
    setLanguage(nextLang);
    setSpokenDetectedLang(null);
    if (
      nextLang !== "auto" &&
      (!text.trim() || Object.values(EXAMPLE_BY_LANG).includes(text.trim()))
    ) {
      setText(EXAMPLE_BY_LANG[nextLang]);
      setIsDailyChallenge(false);
    }
  };

  const handleApplyRecipe = (recipe: TrapRecipe) => {
    setLanguage(recipe.language);
    setSpokenDetectedLang(null);
    setIsDailyChallenge(false);
    setText(recipe.sentence);
    saveDraftToSession(recipe.sentence);
    setMicBanner(null);
    setErrorMsg(null);
  };

  const handleToggleDailyChallenge = () => {
    if (!dailyChallenge) return;
    if (isDailyChallenge) {
      setIsDailyChallenge(false);
      return;
    }
    setLanguage(dailyChallenge.suggestedLanguage);
    setSpokenDetectedLang(null);
    setText(dailyChallenge.exampleSentence);
    setIsDailyChallenge(true);
    setMicBanner(null);
    setErrorMsg(null);
  };

  const handleSetSelfImpression = (
    sentenceId: string,
    choice: "correct" | "wrong",
  ) => {
    setSelfImpressions((prev) => {
      const next = { ...prev, [sentenceId]: choice };
      try {
        window.localStorage.setItem(SELF_NOTES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const stopRecording = () => {
    isRecordingRef.current = false;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setLiveHearingText("");
    setMicRecording(false);
  };

  const startRecording = async () => {
    setMicError(null);
    setMicBanner(null);
    setSpokenDetectedLang(null);
    setLiveHearingText("");
    setText("");
    saveDraftToSession("");
    lastSarvamLiveRef.current = "";
    lastLiveSentAtRef.current = Date.now();
    liveInFlightRef.current = false;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError(
        "Microphone recording is unsupported in this browser. Type your sentence below instead.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      isRecordingRef.current = true;

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      // Instant browser interim speech caption while Sarvam streams refined transcripts every ~1.6s
      const win = window as BrowserWindowWithSpeech;
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang =
            activeLangRef.current === "marathi" ||
            activeLangRef.current === "marathi_english"
              ? "mr-IN"
              : activeLangRef.current === "hindi"
                ? "hi-IN"
                : "en-IN";

          rec.onresult = (ev) => {
            if (!isRecordingRef.current) return;
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              const t = ev.results[i]?.[0]?.transcript?.trim();
              if (t) parts.push(t);
            }
            const heard = parts.join(" ").trim();
            if (!heard) return;
            setLiveHearingText(heard);
            if (!lastSarvamLiveRef.current) {
              setText(heard);
            }
          };
          rec.onerror = () => {
            // Silently rely on Sarvam rolling transcription
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          recognitionRef.current = null;
        }
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }

        const now = Date.now();
        if (
          isRecordingRef.current &&
          !liveInFlightRef.current &&
          now - lastLiveSentAtRef.current >= 1600
        ) {
          const rawMime = recorder.mimeType || "audio/webm";
          const baseMime = rawMime.split(";")[0]?.trim() || "audio/webm";
          const ext = baseMime.includes("mp4") ? "mp4" : "webm";
          const liveBlob = new Blob(chunksRef.current, { type: baseMime });

          if (liveBlob.size >= 1200) {
            liveInFlightRef.current = true;
            lastLiveSentAtRef.current = now;

            const fd = new FormData();
            fd.append("audio", liveBlob, `speech.${ext}`);
            fd.append("language", activeLangRef.current);
            fd.append("live", "1");

            fetch("/api/transcribe", {
              method: "POST",
              body: fd,
            })
              .then(async (res) => {
                if (!res.ok || !isRecordingRef.current) return;
                const data = await res.json();
                if (!isRecordingRef.current) return;
                const liveTranscript =
                  typeof data?.transcript === "string"
                    ? data.transcript.trim()
                    : "";
                if (liveTranscript) {
                  lastSarvamLiveRef.current = liveTranscript;
                  setText(liveTranscript);
                  saveDraftToSession(liveTranscript);
                  const suggested = data?.suggestedLanguage as
                    | LanguageKey
                    | undefined;
                  if (suggested && LANGUAGE_LABELS[suggested]) {
                    setSpokenDetectedLang(suggested);
                  }
                }
              })
              .catch(() => {
                // Non-fatal during live recording; final onstop handles transcription
              })
              .finally(() => {
                liveInFlightRef.current = false;
              });
          }
        }
      };

      recorder.onstop = async () => {
        isRecordingRef.current = false;
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // Ignore stop errors
          }
          recognitionRef.current = null;
        }
        setLiveHearingText("");
        for (const track of stream.getTracks()) track.stop();
        streamRef.current = null;

        const rawMime = recorder.mimeType || "audio/webm";
        const baseMime = rawMime.split(";")[0]?.trim() || "audio/webm";
        const ext = baseMime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type: baseMime });
        chunksRef.current = [];

        if (blob.size < 800) {
          setMicError("Couldn't hear you, record again.");
          return;
        }

        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, `speech.${ext}`);
          fd.append("language", activeLangRef.current);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: fd,
          });
          const data = await res.json();
          if (!res.ok) {
            if (lastSarvamLiveRef.current) {
              setText(lastSarvamLiveRef.current);
              saveDraftToSession(lastSarvamLiveRef.current);
              return;
            }
            setMicError(data?.error ?? "Couldn't hear you, record again.");
            return;
          }

          setText(data.transcript);
          saveDraftToSession(data.transcript);
          setIsDailyChallenge(false);
          const suggested = data?.suggestedLanguage as LanguageKey | undefined;
          if (suggested && LANGUAGE_LABELS[suggested]) {
            setSpokenDetectedLang(suggested);
            setMicBanner(
              activeLangRef.current === "auto"
                ? `Recognized ${LANGUAGE_LABELS[suggested]} speech. Edit below or generate voice directly.`
                : "Check and edit what was heard, and confirm the language above before generating.",
            );
          } else {
            setMicBanner(
              "Check and edit what was heard, and confirm the language above before generating.",
            );
          }
        } catch {
          setMicError(
            "Network error while transcribing speech. Try recording again or type below.",
          );
        } finally {
          setTranscribing(false);
        }
      };

      setMicSeconds(0);
      setMicRecording(true);
      recorder.start(400);

      let elapsed = 0;
      timerRef.current = window.setInterval(() => {
        elapsed += 1;
        setMicSeconds(elapsed);
        if (elapsed >= MAX_RECORD_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setMicError(
        "Microphone access was blocked or unavailable. Type your sentence below instead.",
      );
      setMicRecording(false);
    }
  };

  const wordCount = countWords(text);
  const trapAnalysis = analyzeTrapIngredients(text);
  const previewDetectedLang: LanguageKey | null =
    language === "auto" && text.trim().length > 0
      ? detectLanguageLocally(text, spokenDetectedLang ?? undefined)
      : null;
  const votesNeeded =
    VOTES_PER_BONUS_SHOT - (votesTowardNextShot % VOTES_PER_BONUS_SHOT);
  const canSubmit =
    !loadingState &&
    !migrationNeeded &&
    !dailyCapReached &&
    shots > 0 &&
    !submitting &&
    !micRecording &&
    !transcribing &&
    wordCount >= 3 &&
    text.trim().length <= MAX_SENTENCE_CHARS;

  const submitSentence = async () => {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          language,
          isDailyChallenge,
        }),
      });

      const data = await res.json();
      if (typeof data?.shotsLeft === "number") {
        setShots(data.shotsLeft);
      }

      if (!res.ok) {
        if (data?.code === "daily_cap_reached") {
          setDailyCapReached(true);
        }
        if (data?.code === "no_shots_left") {
          setShots(0);
        }
        setErrorMsg(data?.error ?? "Unable to generate audio. Try again.");
        return;
      }

      const result: SubmissionResult = {
        sentenceId: data.sentenceId,
        clipId: data.clipId ?? null,
        isApprovedForVoting: Boolean(data.isApprovedForVoting),
        text: data.text,
        language: data.language,
        autoDetected: Boolean(data.autoDetected),
        status: data.status,
        isDailyChallenge,
        outcome:
          data.status === "review"
            ? "Waiting for review (private)"
            : data.isApprovedForVoting
              ? "Pending (0/3 votes)"
              : "Needs your vote",
        crowdTotal: 0,
        crowdWrong: 0,
        creatorVerdict: null,
        audioUrl: data.audioUrl,
        duplicate: Boolean(data.duplicate),
      };

      setLatestResult(result);
      setLatestClipFinished(false);
      setLatestVerdict(null);
      setLatestWrongReason(null);
      setLatestVoteNote("");
      setLatestVoteError(null);
      setLatestVoteSaved(Boolean(data.isApprovedForVoting || data.duplicate));
      setMicBanner(null);
      saveDraftToSession("");
      if (isDailyChallenge && !data.duplicate) {
        setDailyDoneToday(true);
      }
      playVoteTick();
      if (!data.duplicate) {
        setRecent((prev) => [
          result,
          ...prev.filter((item) => item.sentenceId !== result.sentenceId),
        ]);
      }
    } catch {
      setErrorMsg("Network error while generating voice. Your text is saved.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoteLatestClip = async () => {
    if (
      !latestResult ||
      !latestResult.clipId ||
      !latestClipFinished ||
      !latestVerdict ||
      submittingLatestVote ||
      latestVoteSaved
    ) {
      return;
    }

    setSubmittingLatestVote(true);
    setLatestVoteError(null);

    try {
      const sessionId = getOrCreateVoterSessionId();
      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ballotType: "single",
          sentenceId: latestResult.sentenceId,
          clipAId: latestResult.clipId,
          verdict: latestVerdict,
          wrongReason: latestVerdict === "wrong" ? latestWrongReason : null,
          reason: latestVoteNote,
          sessionId,
          playedBoth: latestClipFinished,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLatestVoteError(data?.error ?? "Could not save your vote.");
        return;
      }

      handleSetSelfImpression(latestResult.sentenceId, latestVerdict);
      playBonusChime();
      setLatestVoteSaved(true);
      setLatestResult((prev) =>
        prev
          ? { ...prev, isApprovedForVoting: true, creatorVerdict: latestVerdict }
          : prev,
      );
      setRecent((prev) =>
        prev.map((item) =>
          item.sentenceId === latestResult.sentenceId
            ? {
                ...item,
                isApprovedForVoting: true,
                creatorVerdict: latestVerdict,
                outcome: "Pending (0/3 votes)",
              }
            : item,
        ),
      );
    } catch {
      setLatestVoteError("Network error while saving vote.");
    } finally {
      setSubmittingLatestVote(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (needsNickname) {
      setNicknameError(null);
      setShowNicknamePrompt(true);
      return;
    }

    await submitSentence();
  };

  const handleSaveNicknameAndSubmit = async () => {
    const nickCheck = validateNickname(pendingNickname);
    if (!nickCheck.ok) {
      setNicknameError(nickCheck.error);
      return;
    }

    setSavingNickname(true);
    setNicknameError(null);

    try {
      const res = await fetch("/api/play/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickCheck.nickname,
          languages:
            preferredLanguages.length > 0
              ? preferredLanguages
              : ["hindi", "hinglish"],
          mode: "play",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNicknameError(data?.error ?? "Unable to save nickname.");
        return;
      }

      setNeedsNickname(false);
      setShowNicknamePrompt(false);
      await submitSentence();
    } catch {
      setNicknameError("Network error while saving nickname.");
    } finally {
      setSavingNickname(false);
    }
  };

  const visibleRecent = showAllRecent ? recent : recent.slice(0, 6);

  return (
    <div className="max-w-[1040px] mx-auto px-5 md:px-8 py-10 md:py-16 space-y-10">
      {/* 1. Centered single-line heading right below NavBar */}
      <div className="text-center space-y-2">
        <h1 className="font-display font-normal text-[clamp(1.375rem,3.3vw,2.625rem)] leading-[1.12] tracking-[var(--tracking-display)] text-ink md:whitespace-nowrap">
          Trip the voice.{" "}
          <span className="text-[var(--color-stone)]">Hear it read back</span>
        </h1>
      </div>

      {migrationNeeded ? (
        <div className="max-w-[780px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 text-center space-y-3">
          <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
            Game setup pending
          </h2>
          <p className="text-base text-muted">
            Complete the database setup, then reload this page to start playing.
          </p>
        </div>
      ) : (
        <>
          {/* Zero-shots banner */}
          {!loadingState && !dailyCapReached && shots <= 0 && (
            <section className="max-w-[820px] mx-auto rounded-card border border-rule bg-[var(--color-clay-soft)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-rise">
              <div className="space-y-1 text-center sm:text-left">
                <p className="text-base font-medium text-ink">No shots left</p>
                <p className="text-sm text-[var(--color-stone)] num">
                  Vote on {votesNeeded} more{" "}
                  {votesNeeded === 1 ? "clip" : "clips"} to earn your next shot.
                </p>
              </div>
              <Link
                href="/vote?reason=no_shots"
                className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink px-6 min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
              >
                Vote to earn a shot
              </Link>
            </section>
          )}

          {/* 2. Centered Input Section */}
          <section
            aria-label="Sentence input"
            className="max-w-[820px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8 md:p-10"
          >
            <form onSubmit={handleSubmit} className="space-y-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="flex flex-wrap items-center justify-center sm:justify-start gap-2"
                  role="group"
                  aria-label="Choose language"
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageChange("auto")}
                    className={`rounded-pill px-4 min-h-[42px] text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px ${
                      language === "auto"
                        ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                        : "bg-paper text-[var(--color-stone)] border border-rule hover:bg-paper-2"
                    }`}
                  >
                    Auto-detect
                  </button>
                  {LANGUAGES.map((lang) => {
                    const active = language === lang.key;
                    return (
                      <button
                        key={lang.key}
                        type="button"
                        onClick={() => handleLanguageChange(lang.key)}
                        className={`rounded-pill px-4 min-h-[42px] text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px ${
                          active
                            ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                            : "bg-paper text-[var(--color-stone)] border border-rule hover:bg-paper-2"
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>

                <ShotProgressPips
                  shots={shots}
                  votesTowardNextShot={votesTowardNextShot}
                  dailyCapReached={dailyCapReached}
                  loading={loadingState}
                />
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="play-sentence-input"
                    className="text-sm font-medium text-ink"
                  >
                    Your tricky sentence
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {dailyChallenge && (
                      <button
                        type="button"
                        onClick={handleToggleDailyChallenge}
                        className={`rounded-pill px-4 min-h-[40px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                          isDailyChallenge
                            ? "bg-[var(--color-gold-pale)] text-[var(--color-clay)] border border-[var(--color-gold)]/40"
                            : dailyDoneToday
                              ? "bg-[var(--color-sage-pale)] text-[var(--color-olive)] border border-rule"
                              : "bg-paper text-[var(--color-stone)] border border-rule hover:bg-paper-2"
                        }`}
                      >
                        {isDailyChallenge
                          ? "Daily quest active"
                          : dailyDoneToday
                            ? "Daily quest done"
                            : "Daily quest"}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={transcribing || submitting}
                      onClick={micRecording ? stopRecording : startRecording}
                      className={`inline-flex items-center gap-2 rounded-pill px-4 min-h-[40px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50 ${
                        micRecording
                          ? "bg-[var(--color-clay)] text-paper"
                          : "bg-paper text-[var(--color-stone)] border border-rule hover:bg-paper-2"
                      }`}
                    >
                      {micRecording && (
                        <span
                          aria-hidden="true"
                          className="inline-block w-2 h-2 rounded-full bg-paper animate-pulse-dot"
                        />
                      )}
                      <span className="num whitespace-nowrap">
                        {micRecording
                          ? `Stop 0:${micSeconds.toString().padStart(2, "0")}/0:15`
                          : transcribing
                            ? "Transcribing…"
                            : "Speak (15s)"}
                      </span>
                    </button>
                  </div>
                </div>

                {isDailyChallenge && dailyChallenge && (
                  <div className="rounded-[var(--radius-well)] bg-[var(--color-gold-pale)]/60 px-4 py-3 text-xs text-[var(--color-stone)] animate-fade-rise">
                    <span className="font-medium text-ink">
                      {dailyChallenge.title}:
                    </span>{" "}
                    {dailyChallenge.prompt}
                  </div>
                )}

                {micRecording && (
                  <p className="text-xs font-medium text-[var(--color-stone)] animate-fade-rise">
                    {liveHearingText
                      ? `Hearing: ${liveHearingText}`
                      : "Listening… speak naturally and words will appear below."}
                  </p>
                )}

                {micBanner && (
                  <p className="text-xs font-medium text-[var(--color-olive)] animate-fade-rise">
                    {micBanner}
                  </p>
                )}

                {micError && (
                  <p className="text-xs text-[var(--color-error)]" role="alert">
                    {micError}
                  </p>
                )}

                {/* Trap starter recipes for fast one-tap testing */}
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Try a trap starter"
                >
                  <span className="text-xs text-muted mr-1">Try a trap:</span>
                  {TRAP_RECIPES.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => handleApplyRecipe(recipe)}
                      className="rounded-pill border border-rule bg-paper hover:bg-paper-2 text-[var(--color-stone)] px-3 min-h-[34px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px"
                    >
                      {recipe.label}
                    </button>
                  ))}
                </div>

                <textarea
                  id="play-sentence-input"
                  rows={3}
                  maxLength={MAX_SENTENCE_CHARS}
                  readOnly={micRecording}
                  value={text}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setText(nextVal);
                    saveDraftToSession(nextVal);
                    if (spokenDetectedLang) setSpokenDetectedLang(null);
                  }}
                  placeholder={
                    micRecording
                      ? "Listening… speak now"
                      : "Type or speak at least 3 words in Hindi, Marathi, Hinglish, or Marathi-English"
                  }
                  className="w-full rounded-[var(--radius-well)] border border-rule bg-paper p-4 text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-2 focus:outline-focus resize-y transition-colors duration-150"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted num">
                  <span>
                    {previewDetectedLang
                      ? `Auto-detected: ${LANGUAGE_LABELS[previewDetectedLang]} (reads unchanged)`
                      : "Reads unchanged, no translation"}
                  </span>
                  <span>
                    {wordCount} words, {text.trim().length}/{MAX_SENTENCE_CHARS}{" "}
                    chars
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span
                    className={`rounded-pill px-2.5 py-0.5 text-xs font-medium ${
                      trapAnalysis.tier === "Strong trap"
                        ? "bg-[var(--color-sage-pale)] text-[var(--color-olive)]"
                        : trapAnalysis.tier === "Good trap"
                          ? "bg-[var(--color-gold-pale)] text-[var(--color-clay)]"
                          : "bg-paper text-muted border border-rule"
                    }`}
                  >
                    {trapAnalysis.tier}
                  </span>
                  {trapAnalysis.traits.map((trait) => (
                    <span
                      key={trait}
                      className="rounded-pill border border-rule bg-paper px-2.5 py-0.5 text-xs text-[var(--color-stone)]"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <p
                  className="text-sm text-[var(--color-error)] text-center"
                  role="alert"
                >
                  {errorMsg}
                </p>
              )}

              {showNicknamePrompt && (
                <div className="rounded-[var(--radius-well)] border border-rule bg-paper p-5 space-y-3 animate-fade-rise">
                  <div className="space-y-1">
                    <label
                      htmlFor="submit-nickname-input"
                      className="block text-sm font-medium text-ink"
                    >
                      Add a player nickname to submit
                    </label>
                    <p className="text-xs text-muted">
                      Asked once for the leaderboard. Your shots and votes stay
                      untouched.
                    </p>
                  </div>
                  <input
                    id="submit-nickname-input"
                    type="text"
                    maxLength={20}
                    value={pendingNickname}
                    onChange={(e) => setPendingNickname(e.target.value)}
                    placeholder="2 to 20 characters (e.g. Aarav)"
                    className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-surface px-3.5 text-sm text-ink placeholder:text-muted focus:outline-2 focus:outline-focus"
                  />
                  {nicknameError && (
                    <p
                      className="text-xs text-[var(--color-error)]"
                      role="alert"
                    >
                      {nicknameError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNicknamePrompt(false);
                        setNicknameError(null);
                      }}
                      className="rounded-pill border border-rule bg-surface hover:bg-paper-2 text-[var(--color-stone)] text-xs font-medium px-4 min-h-[38px] cursor-pointer transition-colors duration-150"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingNickname || submitting}
                      onClick={handleSaveNicknameAndSubmit}
                      className="rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-xs font-medium px-5 min-h-[38px] cursor-pointer transition-colors duration-150 disabled:opacity-50"
                    >
                      {savingNickname
                        ? "Saving…"
                        : "Save nickname and generate"}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-center pt-1">
                {shots <= 0 && !loadingState && !dailyCapReached ? (
                  <Link
                    href="/vote?reason=no_shots"
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-8 min-h-[48px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
                  >
                    Vote {votesNeeded} more{" "}
                    {votesNeeded === 1 ? "time" : "times"} to earn +1 shot
                  </Link>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-8 min-h-[48px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submitting ? "Generating…" : "Generate voice"}
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* 3. Centered Answer AI gives Section */}
          <section
            id="voice-response-section"
            aria-label="Voice playback"
            className="max-w-[820px] mx-auto rounded-card border border-rule bg-surface shadow-card p-6 sm:p-8"
          >
            {latestResult ? (
              <div className="space-y-5 animate-peak-pop">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="rounded-pill bg-[var(--color-sage-pale)] px-3 py-1 text-xs font-medium text-[var(--color-olive)]">
                      Clip ready
                    </span>
                    <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                      {latestResult.duplicate
                        ? "Played earlier (no shot spent)"
                        : "Voice response"}
                    </h2>
                  </div>
                  <span className="text-xs text-muted">
                    {latestResult.autoDetected
                      ? `Auto-detected (${LANGUAGE_LABELS[latestResult.language]})`
                      : LANGUAGE_LABELS[latestResult.language]}
                  </span>
                </div>

                <div className="rounded-[var(--radius-well)] bg-paper border border-rule p-5">
                  <p className="text-lg leading-[1.55] text-ink break-words">
                    {latestResult.text}
                  </p>
                </div>

                {latestResult.audioUrl ? (
                  <AudioPlayer
                    key={latestResult.sentenceId}
                    label="Play voice clip"
                    src={latestResult.audioUrl}
                    hasFinished={latestClipFinished}
                    onFinished={() => setLatestClipFinished(true)}
                  />
                ) : (
                  <p className="text-sm text-[var(--color-error)]">
                    Audio clip unavailable for playback.
                  </p>
                )}

                {latestResult.status === "review" ? (
                  <p className="text-sm text-muted">
                    Held for a quick check. You can hear it now, and it stays
                    private until approved.
                  </p>
                ) : latestResult.clipId && !latestVoteSaved ? (
                  <div className="rounded-[var(--radius-well)] border border-rule bg-paper/70 p-5 space-y-4 animate-fade-rise">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-ink">
                        Vote on your clip to send it to /vote
                      </p>
                      <p className="text-xs text-muted">
                        {latestClipFinished
                          ? "Did the voice say it right?"
                          : "Listen to the full clip above to unlock voting."}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(
                        [
                          { key: "correct", label: "Said correctly" },
                          { key: "wrong", label: "Something is wrong" },
                        ] as const
                      ).map((opt) => {
                        const selected = latestVerdict === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={!latestClipFinished || submittingLatestVote}
                            onClick={() => {
                              setLatestVerdict(opt.key);
                              if (opt.key === "correct") {
                                setLatestWrongReason(null);
                              }
                            }}
                            className={`rounded-pill px-4 min-h-[44px] text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed ${
                              selected
                                ? opt.key === "wrong"
                                  ? "bg-[var(--color-clay)] text-[var(--color-on-stone)]"
                                  : "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                                : "bg-surface border border-rule text-[var(--color-stone)] hover:bg-paper-2 cursor-pointer"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {latestVerdict === "wrong" && (
                      <div className="space-y-3 animate-fade-rise">
                        <div className="flex flex-wrap gap-2">
                          {WRONG_REASON_OPTIONS.map((opt) => {
                            const selected = latestWrongReason === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={submittingLatestVote}
                                onClick={() =>
                                  setLatestWrongReason(
                                    selected ? null : opt.key,
                                  )
                                }
                                className={`rounded-pill px-3.5 min-h-[38px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                                  selected
                                    ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                                    : "bg-surface border border-rule text-[var(--color-stone)] hover:bg-paper-2"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          maxLength={300}
                          value={latestVoteNote}
                          onChange={(e) => setLatestVoteNote(e.target.value)}
                          placeholder="Add an optional note about what slipped"
                          className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-surface px-3.5 text-sm text-ink placeholder:text-muted focus:outline-2 focus:outline-focus"
                        />
                      </div>
                    )}

                    {latestVoteError && (
                      <p
                        className="text-xs text-[var(--color-error)]"
                        role="alert"
                      >
                        {latestVoteError}
                      </p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={
                          !latestClipFinished ||
                          latestVerdict === null ||
                          submittingLatestVote
                        }
                        onClick={handleVoteLatestClip}
                        className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm font-medium px-6 min-h-[44px] whitespace-nowrap cursor-pointer transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {submittingLatestVote
                          ? "Sending…"
                          : "Submit vote and post to /vote"}
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-rule">
                  <span className="text-sm text-muted">
                    {latestVoteSaved
                      ? "Your clip is live on /vote. Listen to other players too."
                      : shots <= 0
                        ? `No shots left. Vote on ${votesNeeded} more clips to earn your next shot.`
                        : "Hear clips from other players and cast your vote."}
                  </span>
                  <Link
                    href="/vote"
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px"
                  >
                    Vote on others
                  </Link>
                </div>
              </div>
            ) : (
              <div className="py-4 text-center space-y-1.5">
                <h2 className="font-display font-normal text-lg text-ink">
                  Voice playback
                </h2>
                <p className="text-sm text-muted">
                  Generate a sentence above to hear how the AI voice reads it
                  back.
                </p>
              </div>
            )}
          </section>

          {/* 4. Centered "My Input Sentences" 3-Column Grid + Quick Self-Vote + "More Sentences" */}
          <section
            aria-label="My input sentences"
            className="pt-4 space-y-8"
          >
            <div className="text-center space-y-1.5">
              <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                My input sentences
              </h2>
              <p className="text-sm text-muted">
                Play back your clips, note your own impression, or vote on
                other players.
              </p>
            </div>

            {recent.length === 0 ? (
              <div className="max-w-[820px] mx-auto rounded-card border border-rule bg-surface p-8 text-center text-sm text-muted">
                Your generated sentences will appear here in cards as soon as
                you submit your first one.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {visibleRecent.map((item, idx) => {
                  const selfChoice =
                    item.creatorVerdict ?? selfImpressions[item.sentenceId];
                  const crowdTotal = item.crowdTotal ?? 0;
                  const crowdWrong = item.crowdWrong ?? 0;
                  const isConfirmedTrip =
                    item.status === "public" &&
                    crowdTotal >= 3 &&
                    crowdWrong > crowdTotal / 2;
                  return (
                    <article
                      key={item.sentenceId}
                      className={`h-full rounded-card border bg-surface shadow-card p-5 flex flex-col justify-between gap-4 min-w-0 ${
                        isConfirmedTrip
                          ? "border-[var(--color-olive)]"
                          : idx === 0
                            ? "border-[var(--color-accent)]"
                            : "border-rule"
                      }`}
                    >
                      <div className="space-y-3 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span>{LANGUAGE_LABELS[item.language]}</span>
                          <span
                            className={`rounded-pill px-2.5 py-0.5 font-medium ${
                              isConfirmedTrip
                                ? "bg-[var(--color-sage-pale)] text-[var(--color-olive)]"
                                : "bg-paper text-[var(--color-stone)]"
                            }`}
                          >
                            {item.outcome ?? item.status}
                          </span>
                        </div>

                        <p className="text-sm sm:text-base leading-[1.5] text-ink break-words">
                          {item.text}
                        </p>

                        {item.status === "public" && item.isApprovedForVoting !== false && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-well)] bg-paper px-3 py-2 text-xs num">
                            <span className="inline-flex items-center gap-1.5 text-[var(--color-stone)]">
                              <span
                                className="inline-flex items-center gap-1"
                                aria-label={`${Math.min(3, crowdTotal)} of 3 crowd votes`}
                              >
                                {[0, 1, 2].map((pip) => (
                                  <span
                                    key={pip}
                                    aria-hidden="true"
                                    className={`w-2 h-2 rounded-full ${
                                      pip < crowdTotal
                                        ? crowdWrong > crowdTotal / 2
                                          ? "bg-[var(--color-clay)]"
                                          : "bg-[var(--color-stone)]"
                                        : "bg-paper-3"
                                    }`}
                                  />
                                ))}
                              </span>
                              <span>
                                Crowd {crowdTotal}/3 ({crowdWrong} wrong)
                              </span>
                            </span>
                            {selfChoice && (
                              <span className="text-muted">
                                You:{" "}
                                {selfChoice === "wrong"
                                  ? "Slipped"
                                  : "Right"}
                              </span>
                            )}
                          </div>
                        )}

                        {item.audioUrl && (
                          <AudioPlayer
                            key={`recent-${item.sentenceId}`}
                            label="Play"
                            src={item.audioUrl}
                          />
                        )}
                      </div>

                      <div className="pt-3 border-t border-rule space-y-2">
                        {item.status === "public" &&
                        item.isApprovedForVoting === false &&
                        item.clipId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLatestResult(item);
                              setLatestClipFinished(false);
                              setLatestVerdict(null);
                              setLatestWrongReason(null);
                              setLatestVoteNote("");
                              setLatestVoteError(null);
                              setLatestVoteSaved(false);
                              document
                                .getElementById("voice-response-section")
                                ?.scrollIntoView({ behavior: "smooth" });
                            }}
                            className="w-full rounded-pill bg-accent hover:bg-accent-hover text-accent-ink px-4 min-h-[40px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                          >
                            Vote and post to /vote
                          </button>
                        ) : (
                          <>
                            <p className="text-xs text-muted">
                              Your quick check
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetSelfImpression(
                                    item.sentenceId,
                                    "correct",
                                  )
                                }
                                className={`rounded-pill px-3 min-h-[38px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                                  selfChoice === "correct"
                                    ? "bg-[var(--color-stone)] text-[var(--color-on-stone)]"
                                    : "bg-paper border border-rule text-[var(--color-stone)] hover:bg-paper-2"
                                }`}
                              >
                                Sounded right
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetSelfImpression(
                                    item.sentenceId,
                                    "wrong",
                                  )
                                }
                                className={`rounded-pill px-3 min-h-[38px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                                  selfChoice === "wrong"
                                    ? "bg-[var(--color-clay)] text-[var(--color-on-stone)]"
                                    : "bg-paper border border-rule text-[var(--color-stone)] hover:bg-paper-2"
                                }`}
                              >
                                Voice slipped
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Centered "More Sentences" bar */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              {recent.length > 6 && !showAllRecent && (
                <button
                  type="button"
                  onClick={() => setShowAllRecent(true)}
                  className="w-full max-w-[340px] inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-[var(--color-stone)] text-[var(--color-stone)] text-sm font-medium px-6 min-h-[44px] whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px"
                >
                  More sentences ({recent.length - 6})
                </button>
              )}

              <Link
                href="/vote"
                className="w-full max-w-[340px] inline-flex items-center justify-center rounded-pill border border-[var(--color-stone)] bg-surface hover:bg-paper text-[var(--color-stone)] text-sm font-medium px-6 min-h-[44px] whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Vote on more sentences
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
