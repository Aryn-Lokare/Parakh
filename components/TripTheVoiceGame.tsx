"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import type { DailyChallenge } from "@/lib/daily-challenge";
import { countWords, MAX_SENTENCE_CHARS } from "@/lib/game-validation";
import { LANGUAGES, LANGUAGE_LABELS, type LanguageKey } from "@/lib/types";

interface SubmissionResult {
  sentenceId: string;
  text: string;
  language: LanguageKey;
  status: string;
  outcome?: string;
  isDailyChallenge?: boolean;
  audioUrl: string | null;
  duplicate?: boolean;
}

const EXAMPLE_BY_LANG: Record<LanguageKey, string> = {
  hindi: "अरे, इसकी कीमत ₹1,250 कैसे हो गई?",
  marathi: "आपली बैठक 05/03/26 ला होईल.",
  hinglish: "Account se ₹1,25,000 debit ho gaye.",
  marathi_english: "Tumcha OTP 0092 aahe.",
};

const MAX_RECORD_SECONDS = 15;

export function TripTheVoiceGame() {
  const router = useRouter();

  const [language, setLanguage] = useState<LanguageKey>("hindi");
  const [text, setText] = useState<string>(EXAMPLE_BY_LANG.hindi);
  const [shots, setShots] = useState<number>(5);
  const [votesTowardNextShot, setVotesTowardNextShot] = useState<number>(0);
  const [dailyCapReached, setDailyCapReached] = useState(false);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [loadingState, setLoadingState] = useState(true);

  // Onboarding & profile state
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [nickname, setNickname] = useState("");
  const [preferredLanguages, setPreferredLanguages] = useState<LanguageKey[]>([
    "hindi",
    "hinglish",
  ]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Daily challenge state
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(
    null,
  );
  const [isDailyChallenge, setIsDailyChallenge] = useState(false);

  // Speech input state
  const [micRecording, setMicRecording] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [micBanner, setMicBanner] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const activeLangRef = useRef<LanguageKey>(language);

  useEffect(() => {
    activeLangRef.current = language;
  }, [language]);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<SubmissionResult | null>(
    null,
  );
  const [recent, setRecent] = useState<SubmissionResult[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/play/state", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!active) return;
        if (json?.migrationNeeded) {
          setMigrationNeeded(true);
          return;
        }
        if (res.ok && json?.player) {
          setShots(json.player.shots);
          setVotesTowardNextShot(Number(json.player.votesTowardNextShot ?? 0));
          const done = Boolean(json.player.onboardingDone);
          setOnboardingDone(done);
          setShowOnboarding(!done);
          if (json.player.nickname && json.player.nickname !== "Player") {
            setNickname(json.player.nickname);
          }
          const savedLangs = (json.player.languages ?? []) as LanguageKey[];
          if (savedLangs.length > 0) {
            setPreferredLanguages(savedLangs);
            setLanguage(savedLangs[0]);
            setText(EXAMPLE_BY_LANG[savedLangs[0]] ?? EXAMPLE_BY_LANG.hindi);
          }
          setDailyCapReached(Boolean(json.dailyCapReached));
          setDailyChallenge(json.dailyChallenge ?? null);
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
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
    };
  }, []);

  const togglePreferredLanguage = (key: LanguageKey) => {
    setPreferredLanguages((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleSaveOnboarding = async (mode: "play" | "vote") => {
    if (preferredLanguages.length === 0) {
      setProfileError("Select at least one language you are comfortable with.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);

    try {
      const res = await fetch("/api/play/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname.trim(),
          languages: preferredLanguages,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileError(data?.error ?? "Could not save your preferences.");
        return;
      }

      setOnboardingDone(true);
      setShowOnboarding(false);
      window.dispatchEvent(new Event("parakh:onboarding-complete"));

      if (mode === "vote") {
        router.push("/vote");
        return;
      }

      const firstLang = preferredLanguages[0];
      setLanguage(firstLang);
      if (!text.trim() || Object.values(EXAMPLE_BY_LANG).includes(text.trim())) {
        setText(EXAMPLE_BY_LANG[firstLang]);
      }
    } catch {
      setProfileError("Network error while saving preferences.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLanguageChange = (nextLang: LanguageKey) => {
    setLanguage(nextLang);
    if (!text.trim() || Object.values(EXAMPLE_BY_LANG).includes(text.trim())) {
      setText(EXAMPLE_BY_LANG[nextLang]);
      setIsDailyChallenge(false);
    }
  };

  const handleUseDailyChallenge = () => {
    if (!dailyChallenge) return;
    setLanguage(dailyChallenge.suggestedLanguage);
    setText(dailyChallenge.exampleSentence);
    setIsDailyChallenge(true);
    setMicBanner(null);
    setErrorMsg(null);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setMicRecording(false);
  };

  const startRecording = async () => {
    setMicError(null);
    setMicBanner(null);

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

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        for (const track of stream.getTracks()) track.stop();
        streamRef.current = null;

        const mimeType = recorder.mimeType || "audio/webm";
        const ext = mimeType.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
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
            setMicError(data?.error ?? "Couldn't hear you, record again.");
            return;
          }

          setText(data.transcript);
          setIsDailyChallenge(false);
          setMicBanner(
            "Check and edit what was heard, and confirm the language above before generating.",
          );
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
      recorder.start(250);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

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
        text: data.text,
        language: data.language,
        status: data.status,
        isDailyChallenge,
        outcome:
          data.status === "review"
            ? "Waiting for review (private)"
            : "Pending (0/3 votes)",
        audioUrl: data.audioUrl,
        duplicate: Boolean(data.duplicate),
      };

      setLatestResult(result);
      setMicBanner(null);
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

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-[760px] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-normal text-[length:var(--text-display-s)] leading-[1.06] tracking-[var(--tracking-display)] text-ink">
            Trip the voice.{" "}
            <span className="text-muted">Hear it read back</span>
          </h1>
          <p className="mt-3 text-base text-muted">
            Type or speak a tricky sentence and hear it read back unchanged.
            Publicly visible sentences should omit personal details.
          </p>
        </div>

        {onboardingDone && !migrationNeeded && (
          <button
            type="button"
            onClick={() => setShowOnboarding((v) => !v)}
            className="text-sm text-muted hover:text-ink underline underline-offset-4 whitespace-nowrap cursor-pointer self-start sm:self-end"
          >
            {showOnboarding ? "Close how to play" : "How to play"}
          </button>
        )}
      </div>

      <div className="mt-10 max-w-[760px] space-y-8">
        {migrationNeeded ? (
          <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-3">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Game setup pending
            </h2>
            <p className="text-base text-muted">
              Complete the database setup, then reload this page to start playing.
            </p>
          </div>
        ) : showOnboarding ? (
          <section className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-6">
            <div>
              <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                How Trip the Voice works
              </h2>
              <ol className="mt-4 space-y-2 text-base text-ink-2 list-decimal list-inside">
                <li>Type or speak a tricky sentence (up to 15 seconds).</li>
                <li>Listen to the generated voice clip unchanged.</li>
                <li>
                  Catch a mistake: once 3 other listeners confirm, you earn 1
                  leaderboard point and 3 bonus shots.
                </li>
              </ol>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="onboarding-nickname"
                className="block text-sm font-medium text-ink"
              >
                Nickname for the leaderboard (2 to 20 characters)
              </label>
              <input
                id="onboarding-nickname"
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Aarav or VoiceHunter"
                className="w-full h-11 rounded-[var(--radius-well)] border border-rule bg-surface px-4 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-focus"
              />
            </div>

            <div>
              <p className="text-sm font-medium text-ink mb-2.5">
                Which languages are you comfortable with?
              </p>
              <div className="flex flex-wrap gap-2.5">
                {LANGUAGES.map((lang) => {
                  const selected = preferredLanguages.includes(lang.key);
                  return (
                    <button
                      key={lang.key}
                      type="button"
                      onClick={() => togglePreferredLanguage(lang.key)}
                      className={`rounded-pill px-5 py-2 text-sm font-normal whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        selected
                          ? "bg-ink text-paper"
                          : "bg-paper-2 text-ink hover:bg-paper-3"
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[var(--radius-well)] bg-paper-2 p-4 space-y-1 text-xs text-muted">
              <p className="text-ink font-medium">
                Your sentence may be shown publicly. Do not include personal
                details.
              </p>
              <p>
                No login required. Clearing browser cookies starts a new session
                and progress cannot be recovered.
              </p>
            </div>

            {profileError && (
              <p className="text-sm text-accent" role="alert">
                {profileError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => handleSaveOnboarding("play")}
                className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 py-3 whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50"
              >
                {savingProfile ? "Saving…" : "Start playing"}
              </button>

              <button
                type="button"
                disabled={savingProfile}
                onClick={() => handleSaveOnboarding("vote")}
                className="inline-flex items-center justify-center rounded-pill border border-rule bg-surface hover:border-ink hover:bg-paper-2 text-ink text-base font-medium px-6 py-3 whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50"
              >
                Just listen and vote
              </button>
            </div>
          </section>
        ) : (
          <>
            {!loadingState && !dailyCapReached && shots <= 0 && (
              <section className="rounded-card border border-rule bg-paper-2 p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-base font-medium text-ink">
                    No shots left
                  </p>
                  <p className="text-sm text-muted num">
                    Vote on {5 - (votesTowardNextShot % 5)} more{" "}
                    {5 - (votesTowardNextShot % 5) === 1 ? "clip" : "clips"} to
                    earn your next shot.
                  </p>
                </div>
                <Link
                  href="/vote?reason=no_shots"
                  className="shrink-0 inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px"
                >
                  Vote to earn a shot
                </Link>
              </section>
            )}

            {/* Daily Challenge Card */}
            {dailyChallenge && (
              <section className="rounded-card border border-rule bg-paper-2 p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-accent">
                    Daily challenge ({dailyChallenge.date})
                  </p>
                  <p className="text-base font-medium text-ink">
                    {dailyChallenge.title}
                  </p>
                  <p className="text-sm text-muted">{dailyChallenge.prompt}</p>
                </div>
                <button
                  type="button"
                  onClick={handleUseDailyChallenge}
                  className="shrink-0 rounded-pill border border-rule bg-surface hover:border-ink px-5 py-2.5 text-sm font-medium text-ink whitespace-nowrap cursor-pointer transition-colors duration-150"
                >
                  {isDailyChallenge ? "Challenge loaded" : "Try challenge"}
                </button>
              </section>
            )}

            {/* Main Composer */}
            <div className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Language pills & shot ledger */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-sm font-medium text-ink">
                      Confirm the sentence language
                    </p>
                    <div className="flex items-center gap-3 text-sm text-muted num">
                      <span>
                        {loadingState
                          ? "Loading shots…"
                          : dailyCapReached
                            ? "New shots tomorrow"
                            : `${shots} shots left`}
                      </span>
                      {!loadingState && !dailyCapReached && (
                        <span>({votesTowardNextShot}/5 votes to +1)</span>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap gap-2.5"
                    role="group"
                    aria-label="Choose language"
                  >
                    {LANGUAGES.map((lang) => {
                      const active = language === lang.key;
                      return (
                        <button
                          key={lang.key}
                          type="button"
                          onClick={() => handleLanguageChange(lang.key)}
                          className={`rounded-pill px-5 py-2 text-sm font-normal whitespace-nowrap cursor-pointer transition-colors duration-150 active:translate-y-px ${
                            active
                              ? "bg-ink text-paper"
                              : "bg-paper-2 text-ink hover:bg-paper-3"
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sentence Input + Speech Recorder */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="play-sentence-input"
                      className="text-sm font-medium text-ink"
                    >
                      Your tricky sentence
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={transcribing || submitting}
                        onClick={micRecording ? stopRecording : startRecording}
                        className={`inline-flex items-center gap-2 rounded-pill px-4 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-50 ${
                          micRecording
                            ? "bg-accent text-accent-ink"
                            : "bg-paper-2 text-ink hover:bg-paper-3"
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

                      <span className="text-xs text-muted num">
                        {wordCount} words, {text.trim().length}/
                        {MAX_SENTENCE_CHARS} chars
                      </span>
                    </div>
                  </div>

                  {micBanner && (
                    <p className="mb-2 text-xs font-medium text-ink">
                      {micBanner}
                    </p>
                  )}

                  {micError && (
                    <p className="mb-2 text-xs text-accent" role="alert">
                      {micError}
                    </p>
                  )}

                  <textarea
                    id="play-sentence-input"
                    rows={3}
                    maxLength={MAX_SENTENCE_CHARS}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type or speak at least 3 words with numbers, dates, abbreviations, or code-mixing"
                    className="w-full rounded-[var(--radius-well)] border border-rule bg-surface p-4 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-focus resize-y"
                  />
                </div>

                {errorMsg && (
                  <p className="text-sm text-accent" role="alert">
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <span className="text-xs text-muted">
                    {dailyCapReached
                      ? "New shots tomorrow. Voting stays open."
                      : shots <= 0
                        ? `No shots left. Vote on ${5 - (votesTowardNextShot % 5)} more clips to earn your next shot.`
                        : wordCount < 3
                          ? "Write at least 3 words to generate."
                          : "Generates one voice clip for listeners to judge."}
                  </span>

                  {shots <= 0 && !loadingState && !dailyCapReached ? (
                    <Link
                      href="/vote?reason=no_shots"
                      className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
                    >
                      Vote to earn a shot
                    </Link>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-base font-medium px-6 py-3 whitespace-nowrap transition-colors duration-150 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {submitting ? "Generating…" : "Generate voice"}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </>
        )}

        {/* Latest generated result */}
        {latestResult && (
          <section className="rounded-card border border-rule bg-surface shadow-card p-6 md:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
                {latestResult.duplicate
                  ? "Already played earlier (no shot spent)"
                  : "Listen to your clip"}
              </h2>
              <span className="text-xs text-muted">
                {LANGUAGE_LABELS[latestResult.language]}
              </span>
            </div>

            <div className="rounded-[var(--radius-well)] bg-paper-2 p-5">
              <p className="text-lg leading-[1.55] text-ink break-words">
                {latestResult.text}
              </p>
            </div>

            {latestResult.audioUrl ? (
              <AudioPlayer
                key={latestResult.sentenceId}
                label="Play voice clip"
                src={latestResult.audioUrl}
              />
            ) : (
              <p className="text-sm text-accent">
                Audio clip unavailable for playback.
              </p>
            )}

            {latestResult.status === "review" && (
              <p className="text-sm text-muted">
                Held for a quick check. You can hear it now, and it stays private
                until approved.
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-rule">
              <span className="text-sm text-muted">
                {shots <= 0
                  ? `No shots left. Vote on ${5 - (votesTowardNextShot % 5)} more clips to earn your next shot.`
                  : "Listen complete? Help judge clips from other players."}
              </span>
              <Link
                href="/vote"
                className="inline-flex items-center justify-center rounded-pill bg-accent hover:bg-accent-hover text-accent-ink text-sm md:text-base font-medium px-6 py-2.5 whitespace-nowrap transition-colors duration-150 active:translate-y-px"
              >
                Vote on others
              </Link>
            </div>
          </section>
        )}

        {/* Recent submissions by this player */}
        {recent.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-rule">
            <h2 className="font-display font-normal text-[length:var(--text-title)] leading-[1.2] text-ink">
              Your recent sentences
            </h2>
            <div className="space-y-3">
              {recent.map((item) => (
                <div
                  key={item.sentenceId}
                  className="rounded-card border border-rule bg-surface p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {LANGUAGE_LABELS[item.language]}
                      {item.isDailyChallenge ? " (Daily challenge)" : ""}
                    </span>
                    <span>{item.outcome ?? `Status: ${item.status}`}</span>
                  </div>
                  <p className="text-base text-ink break-words">{item.text}</p>
                  {item.audioUrl && (
                    <AudioPlayer
                      key={`recent-${item.sentenceId}`}
                      label="Play clip"
                      src={item.audioUrl}
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap gap-6">
          <Link
            href="/vote"
            className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            Vote on clips
          </Link>
          <Link
            href="/leaderboard"
            className="text-sm text-muted hover:text-ink underline underline-offset-4 transition-colors duration-150 whitespace-nowrap"
          >
            View leaderboard
          </Link>
        </div>
      </div>
    </div>
  );
}
