"use client";

import { VOTES_PER_BONUS_SHOT } from "@/lib/types";

interface ShotProgressPipsProps {
  shots?: number | null;
  votesTowardNextShot: number;
  dailyCapReached?: boolean;
  loading?: boolean;
  showShotsCount?: boolean;
}

const PIP_INDEXES = Array.from({ length: VOTES_PER_BONUS_SHOT }, (_, i) => i);

export function ShotProgressPips({
  shots,
  votesTowardNextShot,
  dailyCapReached = false,
  loading = false,
  showShotsCount = true,
}: ShotProgressPipsProps) {
  const filled =
    ((votesTowardNextShot % VOTES_PER_BONUS_SHOT) + VOTES_PER_BONUS_SHOT) %
    VOTES_PER_BONUS_SHOT;
  const needed = VOTES_PER_BONUS_SHOT - filled;

  if (loading) {
    return (
      <span className="inline-flex items-center rounded-pill bg-[var(--color-gold-pale)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-clay)] num">
        Loading shots…
      </span>
    );
  }

  if (dailyCapReached) {
    return (
      <span className="inline-flex items-center rounded-pill bg-[var(--color-gold-pale)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-clay)]">
        New shots tomorrow
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5 rounded-pill bg-[var(--color-gold-pale)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-clay)] num max-w-full">
      {showShotsCount && typeof shots === "number" && (
        <span>
          {shots} {shots === 1 ? "shot" : "shots"} left
        </span>
      )}

      <span
        className="inline-flex items-center gap-1"
        aria-label={`${filled} of ${VOTES_PER_BONUS_SHOT} votes toward next shot`}
      >
        {PIP_INDEXES.map((pip) => (
          <span
            key={pip}
            aria-hidden="true"
            className={`w-2 h-2 rounded-full transition-colors duration-150 ${
              pip < filled ? "bg-[var(--color-clay)]" : "bg-paper-3"
            }`}
          />
        ))}
      </span>

      <span>
        {needed} {needed === 1 ? "vote" : "votes"} for +1 shot
      </span>
    </div>
  );
}
