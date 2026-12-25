export function HeroWave() {
  return (
    <div className="w-full overflow-hidden py-2" aria-hidden="true">
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="w-full h-14 md:h-20 block"
      >
        <path
          d="M0 36 C 180 8, 360 64, 540 36 C 720 8, 900 64, 1080 36 C 1260 8, 1350 54, 1440 36 L 1440 72 L 0 72 Z"
          className="fill-paper-2/55"
        />
        <path
          d="M0 36 C 180 8, 360 64, 540 36 C 720 8, 900 64, 1080 36 C 1260 8, 1350 54, 1440 36"
          fill="none"
          className="stroke-rule"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M0 42 C 210 64, 410 14, 630 42 C 850 70, 1050 18, 1270 42 C 1360 52, 1405 46, 1440 40"
          fill="none"
          className="stroke-accent/45"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
