"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/components/client";
import { useT } from "@/i18n/client";
import type { LevelId, MissionId, MissionView, OnboardingAction, Progress, ProgressUpdate } from "@/lib/onboarding";
import "./guide.css";
import { Pointer, Tour } from "./tour";
import { Tracker } from "./tracker";
import { Welcome } from "./welcome";

/** Something was just verified: shown once, in the tracker (or at the end of the tour). */
export type Moment = { missions: MissionId[]; level: LevelId | null; points: number };

type Guide = {
  p: Progress;
  moment: Moment | null;
  clearMoment: () => void;
  /** Missions still open, the suggested one first */
  open: MissionView[];
  send: (a: OnboardingAction) => Promise<void>;
  startTour: () => void;
  goTo: (m: MissionView) => void;
};

const Ctx = createContext<Guide | null>(null);
export function useGuide() {
  const g = useContext(Ctx);
  if (!g) throw new Error("useGuide needs OnboardingProvider");
  return g;
}

/** Labels of real buttons, so mission texts always name them as they appear on screen. */
export function useLabels() {
  const { t } = useT();
  return { new: t("leads.new"), note: t("lead.saveNote"), visit: t("lead.bookVisit"), deal: t("deals.new"), engage: t("nav.engage"), menu: t("guide.menu") };
}

export function OnboardingProvider({ initial, name, children }: { initial: Progress; name: string; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  // `initial` is only the starting point: replies to send() are newer than anything a refresh of the layout brings
  const [p, setP] = useState(initial);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [tour, setTour] = useState<number | null>(null);
  const [pointer, setPointer] = useState<{ name: string; path: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // The programme is an extra: if a request fails, the person carries on working and the next check catches up.
  const send = useCallback(async (a: OnboardingAction) => {
    const r = await api<ProgressUpdate>("/api/me/onboarding", "POST", a).catch(() => null);
    if (!r || !alive.current) return;
    setP(r);
    if (!r.fresh.length) return;
    const all = r.levels.flatMap((l) => l.missions);
    setMoment({ missions: r.fresh, level: r.levelUp, points: all.filter((m) => r.fresh.includes(m.id)).reduce((s, m) => s + m.points, 0) });
    setPointer(null);
  }, []);

  const active = p.started && !p.dismissed && !p.complete;
  useAutoCheck(active && tour === null, send);

  const startTour = useCallback(() => {
    setMoment(null);
    setPointer(null);
    const next = p.tour.steps.findIndex((s) => !p.tour.seen.includes(s));
    setTour(Math.max(0, next));
    void send({ action: "start" });
  }, [p, send]);

  const goTo = useCallback((m: MissionView) => {
    setMoment(null);
    if (m.id === "tour") return startTour();
    if (!m.href.startsWith("/app")) return void window.open(m.href, "_blank", "noopener");
    if (m.target) setPointer({ name: m.target, path: m.href.split("?")[0] });
    router.push(m.href);
  }, [router, startTour]);

  const guide = useMemo<Guide>(() => ({
    p, moment, send, startTour, goTo,
    clearMoment: () => setMoment(null),
    open: p.levels.flatMap((l) => l.missions.filter((m) => !m.doneAt)),
  }), [p, moment, send, startTour, goTo]);

  return (
    <Ctx.Provider value={guide}>
      {children}
      {tour !== null ? (
        <Tour index={tour} onIndex={setTour} onClose={() => { setTour(null); setMoment(null); }} />
      ) : p.welcome ? (
        <Welcome name={name} onSkip={() => { setP({ ...p, welcome: false }); void send({ action: "skip" }); }} />
      ) : (
        <>
          {pointer?.path === path && <Pointer name={pointer.name} onDone={() => setPointer(null)} />}
          {path !== "/app/getting-started" && <Tracker />}
        </>
      )}
    </Ctx.Provider>
  );
}

/**
 * Asks the server to check progress when something may have happened: once at the start, after any API call this page
 * makes (saving a note, moving a card...), and on returning to the tab. Never on a timer.
 */
function useAutoCheck(on: boolean, send: Guide["send"]) {
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    const check = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => { last = Date.now(); void send({ action: "check" }); }, delay);
    };
    check(0);
    const calls = new PerformanceObserver((list) => {
      const work = list.getEntries().some((e) => {
        const at = new URL(e.name).pathname;
        return (e as PerformanceResourceTiming).initiatorType === "fetch" && at.startsWith("/api/") && at !== "/api/me/onboarding" && at !== "/api/notifications";
      });
      if (work) check(400);
    });
    calls.observe({ type: "resource" });
    const back = () => { if (document.visibilityState === "visible" && Date.now() - last > 20_000) check(0); };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      calls.disconnect();
      document.removeEventListener("visibilitychange", back);
    };
  }, [on, send]);
}
