"use client";

import { useEffect, useState } from "react";
import type { Box } from "./steps";

export type Target = { name: string; box: Box } | null;

function visible(name: string) {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) if (el.getClientRects().length) return el;
  return null;
}

function pinned(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true;
  return false;
}

/**
 * Follows the first visible [data-tour] element of a comma-separated list: waits for it while a page loads, scrolls
 * it into view, then tracks scrolling, resizing and layout changes. `waiting` is true until the target is found
 * or `patience` runs out; a target that turns up later is still picked up.
 */
export function useTarget(names: string, patience = 2500) {
  const [state, setState] = useState<{ names: string; target: Target; waiting: boolean }>({ names, target: null, waiting: true });
  useEffect(() => {
    if (!names) return;
    let el: HTMLElement | null = null;
    let name = "";
    let last = "";
    // Keep the target in place for a moment: the page may still shift while it loads
    let until = 0;
    let wanted = -1;
    const started = performance.now();
    const tick = () => {
      if (!el?.isConnected || !el.getClientRects().length) {
        el = null;
        for (const n of names.split(",")) if ((el = visible(n))) { name = n; break; }
        until = el && !pinned(el) ? performance.now() + 1500 : 0;
        wanted = -1;
      }
      const r = el?.getBoundingClientRect();
      if (r && performance.now() < until && (wanted >= 0 || r.top < 110 || r.top + Math.min(r.height, innerHeight * 0.4) > innerHeight * 0.6)) {
        const y = Math.max(0, Math.round(scrollY + r.top - 120));
        if (Math.abs(y - wanted) > 4) window.scrollTo({ top: (wanted = y) });
      }
      const box = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      const waiting = !box && performance.now() - started < patience;
      const key = JSON.stringify([box, waiting]);
      if (key === last) return;
      last = key;
      setState({ names, target: box && { name, box }, waiting });
    };
    const first = requestAnimationFrame(tick);
    const timer = setInterval(tick, 120);
    window.addEventListener("scroll", tick, { passive: true, capture: true });
    window.addEventListener("resize", tick);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
      window.removeEventListener("scroll", tick, { capture: true });
      window.removeEventListener("resize", tick);
    };
  }, [names, patience]);
  return state.names === names ? state : { names, target: null, waiting: true };
}
