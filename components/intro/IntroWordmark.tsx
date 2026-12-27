"use client";

import { useEffect, useRef, useState } from "react";

export function IntroWordmark() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(Math.min(1, width / 478));
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="w-full max-w-[478px] flex justify-center">
      <div
        className="relative overflow-visible"
        style={{
          width: `${Math.round(478 * scale)}px`,
          height: `${Math.round(212 * scale)}px`,
        }}
      >
        <div
          className="relative h-[212px] w-[478px] origin-top-left select-none"
          style={{ transform: `scale(${scale})` }}
        >
          {/* Node 144:16 + 129:289: Step-revealed Satoshi Medium wordmark */}
          <div
            className="intro-wordmark-reveal flex h-[212px] w-[478px] items-center font-[family-name:var(--font-wordmark)] text-[157.037px] font-medium leading-none tracking-[-0.05em] whitespace-nowrap"
            aria-label="parakh."
          >
            <span className="-mr-[14.395px] shrink-0 text-[var(--color-arcade-wordmark)]">
              parakh
            </span>
            <span className="shrink-0 text-[var(--color-arcade-dot)]">.</span>
          </div>

          {/* Node 144:17: Orange dot expanding from the period into full-screen wipe */}
          <div
            aria-hidden="true"
            className="intro-dot-wipe pointer-events-none absolute left-[455.2px] top-[156.81px] h-[22px] w-[23px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/intro/orange-dot.svg"
              alt=""
              width={23}
              height={22}
              className="h-[22px] w-[23px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
