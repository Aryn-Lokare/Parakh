const SOUND_MUTED_KEY = "parakh_sound_muted";

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SOUND_MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_MUTED_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

function playToneSequence(notes: { freq: number; delay: number; dur: number }[]) {
  if (typeof window === "undefined" || isSoundMuted()) return;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.delay);
      gain.gain.setValueAtTime(0.001, now + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.06, now + note.delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.delay + note.dur,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.dur + 0.02);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export function playVoteTick(): void {
  playToneSequence([{ freq: 523.25, delay: 0, dur: 0.09 }]);
}

export function playBonusChime(): void {
  playToneSequence([
    { freq: 523.25, delay: 0, dur: 0.11 },
    { freq: 659.25, delay: 0.09, dur: 0.12 },
    { freq: 783.99, delay: 0.18, dur: 0.18 },
  ]);
}
