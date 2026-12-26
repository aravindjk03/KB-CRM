"use client";

import { useEffect, useRef, useState } from "react";
import { RANKS, type Rank } from "./ranks";

/** Rank insignia: four rising bars, filled up to the current rank. */
export function RankMark({ rank, className = "h-5 w-5" }: { rank: Rank; className?: string }) {
  const at = RANKS.indexOf(rank);
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      {RANKS.map((r, i) => (
        <rect key={r} x={1 + i * 4.75} y={13 - i * 4} width="3.25" height={6 + i * 4} rx="0.75" className={`transition-[fill] duration-500 ${i <= at ? "fill-brand" : "fill-border-strong"}`} />
      ))}
    </svg>
  );
}

/** One segment per mission. */
export function Segments({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-sm bg-border">
          <span className={`block h-full origin-left bg-brand transition-transform duration-700 ${i < done ? "scale-x-100" : "scale-x-0"}`} />
        </span>
      ))}
    </div>
  );
}

/** A tick that draws itself once. */
export function DrawnCheck({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden>
      <circle cx="18" cy="18" r="16.5" strokeWidth="2" pathLength={1} className="guide-draw stroke-emerald-700 dark:stroke-emerald-300" />
      <path d="M11 18.5l5 5 9.5-10.5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="guide-draw stroke-emerald-700 [animation-delay:260ms] dark:stroke-emerald-300" />
    </svg>
  );
}

/** Counts up to a new value; jumps straight to it when the person prefers less motion. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1;
      from.current = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown}</>;
}
