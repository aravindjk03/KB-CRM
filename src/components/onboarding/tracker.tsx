"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronDown, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { CountUp, DrawnCheck, RankMark, Segments } from "./parts";
import { useGuide, useLabels } from "./provider";

// Small or full size is remembered on this device. Until someone chooses, phones get the small one.
const KEY = "pp_guide_size";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const setSize = (v: "small" | "full") => {
  try { localStorage.setItem(KEY, v); } catch {}
  listeners.forEach((f) => f());
};
const getSize = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

const DOCK = "fixed right-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 md:right-5 md:bottom-5 print:hidden";
const ICON = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground";

/** The docked panel with the mission in hand. Closing it hides it for good; the account menu brings it back. */
export function Tracker() {
  const { t } = useT();
  const labels = useLabels();
  const { p, open, moment, clearMoment, send, goTo } = useGuide();
  const size = useSyncExternalStore(subscribe, getSize, () => null);
  const [skip, setSkip] = useState(0);
  const [bye, setBye] = useState(false);

  // A level or the whole programme stays until acknowledged; a single mission makes way for the next one
  const brief = moment && !moment.level;
  useEffect(() => {
    if (!brief) return;
    const timer = setTimeout(clearMoment, 6000);
    return () => clearTimeout(timer);
  }, [brief, moment, clearMoment]);
  useEffect(() => {
    if (!bye) return;
    const timer = setTimeout(() => setBye(false), 6000);
    return () => clearTimeout(timer);
  }, [bye]);

  if (bye) return <p role="status" className={`${DOCK} animate-in max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-card px-4 py-3 text-sm shadow-[var(--shadow-lg)] sm:max-w-sm`}>{t("guide.hidden", labels)}</p>;
  if (!p.started || p.dismissed || (p.complete && !moment)) return null;

  const mission = open.length ? open[skip % open.length] : null;
  const level = p.levels.findIndex((l) => (moment?.level ? l.id === moment.level : l.missions.some((m) => m.id === mission?.id)));
  const lv = p.levels[Math.max(0, level)];
  const done = lv.missions.filter((m) => m.doneAt).length;
  const hide = () => { setBye(true); void send({ action: "dismiss" }); };
  const heading = p.complete ? t("guide.allDone") : moment?.level ? t("guide.levelDone") : moment && moment.missions.length > 1 ? t("guide.missionsDone", { n: moment.missions.length }) : t("guide.missionDone");
  const go = (m: NonNullable<typeof mission>) => { setSize(matchMedia("(max-width: 639px)").matches ? "small" : "full"); setSkip(0); goTo(m); };

  return (
    <aside aria-label={t("guide.missions")} className={`${DOCK} max-w-[calc(100vw-1.5rem)]`}>
      <span role="status" className="sr-only">{moment ? `${heading}. +${t("guide.points", { n: moment.points })}` : ""}</span>

      {/* small */}
      <div className={`${size === "small" ? "flex" : size === "full" ? "hidden" : "flex sm:hidden"} items-center rounded-lg border border-border bg-card shadow-[var(--shadow-lg)]`}>
        <button onClick={() => setSize("full")} aria-expanded={false} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg py-1.5 pr-1 pl-3 text-left">
          {moment ? <DrawnCheck className="h-6 w-6" /> : <RankMark rank={p.rank} />}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{moment ? heading : mission && t(`guide.m.${mission.id}`)}</span>
            <span className="block truncate text-[11px] text-muted tabular-nums">{moment ? `+${t("guide.points", { n: moment.points })}` : t("guide.pointsOf", { n: p.points, total: p.total })}</span>
            <span className="sr-only">{t("guide.expand")}</span>
          </span>
        </button>
        <button onClick={hide} aria-label={t("guide.hide")} title={t("guide.hide")} className={`${ICON} mx-1 h-9 w-9`}><X className="h-4 w-4" aria-hidden /></button>
      </div>

      {/* full */}
      <div className={`${size === "small" ? "hidden" : size === "full" ? "block" : "hidden sm:block"} w-[21rem] max-w-full rounded-lg border border-border bg-card shadow-[var(--shadow-lg)]`}>
        <div className="flex items-center gap-1 border-b border-border py-1.5 pr-1.5 pl-4">
          <p className="mr-auto min-w-0 truncate text-xs font-medium text-muted">{t("guide.level", { n: Math.max(0, level) + 1, total: p.levels.length })} · <span className="text-foreground">{t(`guide.l.${lv.id}`)}</span></p>
          <button onClick={() => setSize("small")} aria-label={t("guide.collapse")} title={t("guide.collapse")} className={ICON}><ChevronDown className="h-4 w-4" aria-hidden /></button>
          <button onClick={hide} aria-label={t("guide.hide")} title={t("guide.hide")} className={ICON}><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <div className="p-4">
          <Segments done={done} total={lv.missions.length} label={t("guide.missionsOf", { n: done, total: lv.missions.length })} />
          {moment ? (
            <div key="moment" className="animate-in mt-4">
              <div className="flex items-start gap-3">
                <DrawnCheck />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold">{heading}</h2>
                  <p className="text-sm text-muted">{moment.level || moment.missions.length > 1 ? `+${t("guide.points", { n: moment.points })}` : `${t(`guide.m.${moment.missions[0]}`)} · +${t("guide.points", { n: moment.points })}`}</p>
                </div>
              </div>
              {(moment.level || p.complete) && <p className="mt-4 flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2.5 text-sm font-medium"><RankMark rank={p.rank} />{t("guide.newRank", { rank: t(`guide.r.${p.rank}`) })}</p>}
              <div className="mt-4 flex justify-end">
                {p.complete ? <Link href="/app/getting-started" onClick={clearMoment} className="btn-primary">{t("guide.viewCertificate")}</Link> : <button className="btn-secondary" onClick={clearMoment}>{t("guide.upNext")}</button>}
              </div>
            </div>
          ) : mission && (
            <div key={mission.id} className="animate-in mt-4">
              <h2 className="text-[15px] font-semibold text-balance">{t(`guide.m.${mission.id}`)}</h2>
              <p className="mt-1 text-sm text-pretty text-muted">{t(`guide.m.${mission.id}Body`, { ...labels, n: p.tour.steps.length })}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className="btn-primary" onClick={() => go(mission)}>{t(mission.id !== "tour" ? "guide.goThere" : p.tour.seen.length ? "guide.resumeTour" : "guide.start")}</button>
                {open.length > 1 && <button className="btn-ghost" onClick={() => setSkip((skip + 1) % open.length)}>{t("guide.another")}</button>}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2.5 border-t border-border px-4 py-2.5 text-xs text-muted">
          <RankMark rank={p.rank} className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1"><span className="font-medium text-foreground">{t(`guide.r.${p.rank}`)}</span> · <span className="tabular-nums"><CountUp value={p.points} /> / {p.total}</span></span>
          <Link href="/app/getting-started" className="shrink-0 font-medium text-foreground underline underline-offset-4 hover:text-brand">{t("guide.viewAll")}</Link>
        </div>
      </div>
    </aside>
  );
}
