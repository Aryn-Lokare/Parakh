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

    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setLoadError(true);
      setIsPlaying(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 transition-colors duration-200 hover:border-[#1A1A1E]">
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

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center gap-2 rounded-full bg-[#1A1A1E] text-white text-[14px] font-medium px-4 py-2 shrink-0 cursor-pointer transition-opacity duration-200 hover:opacity-90"
          aria-label={isPlaying ? `Pause ${label}` : `Play ${label}`}
        >
          {isPlaying ? (
            <>
              <span className="inline-block w-2 h-2 rounded-full bg-[#FF5C1A] animate-pulse-dot" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <span aria-hidden="true">▶</span>
              <span>{label}</span>
            </>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="h-1.5 w-full rounded-full bg-[#E8E2D9] overflow-hidden">
            <div
              className="h-full bg-[#1A1A1E] transition-[width] duration-200 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[13px] text-[#6B6B6B]">
            <span>
              {loadError
                ? "Audio failed to load"
                : `${formatSeconds(currentTime)} / ${formatSeconds(duration)}`}
            </span>
            {hasFinished && (
              <span className="text-[#1A1A1E] font-medium">Played</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
