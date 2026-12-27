"use client";

import { useRef, useState } from "react";

interface AudioPlayerProps {
  label: string;
  src: string;
  hasFinished?: boolean;
  onFinished?: () => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function AudioPlayer({
  label,
  src,
  hasFinished = false,
  onFinished,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loadError, setLoadError] = useState(false);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    setLoadError(false);
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setLoadError(true);
      setIsPlaying(false);
    }
  };

  const handleRetry = async () => {
    const el = audioRef.current;
    if (!el) return;
    setLoadError(false);
    el.load();
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setLoadError(true);
      setIsPlaying(false);
    }
  };

  return (
    <div
      className={`rounded-[var(--radius-well)] border p-3.5 sm:p-4 transition-colors duration-[var(--dur-short)] ease-[var(--ease-out)] ${
        isPlaying
          ? "border-[var(--color-stone)] bg-paper"
          : "border-rule bg-paper hover:bg-paper-2/60"
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = e.currentTarget.duration || 0;
          setCurrentTime(cur);
          setDuration(dur);
          setProgress(dur > 0 ? Math.min(100, (cur / dur) * 100) : 0);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setProgress(100);
          onFinished?.();
        }}
        onPause={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setLoadError(true);
        }}
      />

      <div className="flex items-center gap-3.5 sm:gap-4">
        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center justify-center gap-2 rounded-pill bg-[var(--color-stone)] text-[var(--color-on-stone)] text-sm font-medium px-4 min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer transition-opacity duration-150 hover:opacity-90 active:translate-y-px"
          aria-label={isPlaying ? `Pause ${label}` : `Play ${label}`}
        >
          {isPlaying ? (
            <>
              <span
                aria-hidden="true"
                className="inline-block w-2 h-2 rounded-full bg-paper animate-pulse-dot"
              />
              <span>Pause</span>
            </>
          ) : (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="w-3.5 h-3.5 shrink-0"
              >
                <path d="M4.2 2.8a.6.6 0 0 1 .9-.52l8.4 5.2a.6.6 0 0 1 0 1.04l-8.4 5.2A.6.6 0 0 1 4.2 13.2V2.8Z" />
              </svg>
              <span>{label}</span>
            </>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="h-1.5 w-full rounded-full bg-rule overflow-hidden">
            <div
              className="h-full w-full bg-[var(--color-stone)] origin-left transition-transform duration-150 ease-linear"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
            <span className="num">
              {loadError
                ? "Audio failed to load"
                : `${formatSeconds(currentTime)} / ${formatSeconds(duration)}`}
            </span>
            {loadError ? (
              <button
                type="button"
                onClick={handleRetry}
                className="text-[var(--color-error)] hover:underline font-medium cursor-pointer"
              >
                Retry audio
              </button>
            ) : (
              hasFinished && (
                <span className="text-[var(--color-olive)] font-medium animate-fade-rise">
                  Played
                </span>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
