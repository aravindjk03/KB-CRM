"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { DrawnCheck, RankMark, Segments } from "./parts";
import { useGuide, useLabels } from "./provider";
import { placePanel, spotlight, TOUR } from "./steps";
import { useTarget } from "./use-target";

/**
 * The spotlight tour: a modal dialog (so focus stays inside and Escape works) that lights up real elements and walks
 * from screen to screen. A step whose element is missing is shown in the centre instead.
 */
export function Tour({ index, onIndex, onClose }: { index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const { t } = useT();
  const labels = useLabels();
  const { p, moment, send } = useGuide();
  const router = useRouter();
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const steps = p.tour.steps;
  const finished = index >= steps.length;
  const id = steps[Math.min(index, steps.length - 1)];
  const step = TOUR[id];
  const practice = p.levels.flatMap((l) => l.missions).find((m) => m.id === "note")?.href;
  const to = step.path === "lead" ? practice : step.path;

  useEffect(() => dialog.current?.showModal(), []);
  // Each step opens its own screen, once: after that the person's Back button is respected
  const opened = useRef("");
  useEffect(() => {
    if (finished || !to || opened.current === id) return;
    opened.current = id;
    if (path !== to) router.push(to);
  }, [finished, id, to, path, router]);
  const seen = p.tour.seen.includes(id);
  useEffect(() => { if (!finished && !seen) void send({ action: "tour", step: id }); }, [finished, seen, id, send]);
  useEffect(() => next.current?.focus({ preventScroll: true }), [index]);

  const { target, waiting } = useTarget(finished ? "" : step.targets.map((x) => x.name).join(","));
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [height, setHeight] = useState(0);
  const view = typeof window === "undefined" ? { width: 0, height: 0 } : { width: window.innerWidth, height: window.innerHeight };
  const spot = target && !finished ? spotlight(target.box, view, height) : null;
  const spotKey = spot ? JSON.stringify(spot) : "";
  const hold = waiting && !finished;
  useLayoutEffect(() => {
    const place = () => {
      const el = panel.current;
      if (!el || (hold && pos)) return;
      setHeight(el.offsetHeight);
      const at = placePanel(spotKey ? JSON.parse(spotKey) : null, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
      if (at.top !== pos?.top || at.left !== pos?.left) setPos(at);
    };
    place();
    const size = new ResizeObserver(place);
    if (panel.current) size.observe(panel.current);
    window.addEventListener("resize", place);
    return () => { size.disconnect(); window.removeEventListener("resize", place); };
  }, [spotKey, hold, index, pos]);

  const forward = () => onIndex(index + 1);
  const back = () => index > 0 && onIndex(index - 1);
  const body = step.targets.find((x) => x.name === target?.name)?.body ?? step.targets[0].body;

  return (
    <dialog
      ref={dialog}
      className="guide-stage"
      aria-labelledby="guide-step"
      aria-describedby="guide-body"
      onClose={onClose}
      onKeyDown={(e) => {
        if (finished) return;
        if (e.key === "ArrowRight") forward();
        else if (e.key === "ArrowLeft") back();
      }}
    >
      {spot ? <div className="guide-spot" style={spot} /> : <div className="animate-[pp-fade_200ms_ease-out] absolute inset-0 bg-[rgb(8_9_10/0.62)]" />}
      <div
        ref={panel}
        style={pos ?? { opacity: 0 }}
        className="absolute w-[calc(100vw-1.5rem)] max-w-sm rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-lg)] transition-[top,left] duration-300"
      >
        {finished ? (
          <TourEnd onClose={onClose} justDone={Boolean(moment?.missions.includes("tour"))} />
        ) : (
          <>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <p className="eyebrow">{t("guide.step", { n: index + 1, total: steps.length })}</p>
              <button className="btn-ghost -mr-3 min-h-8! py-1! text-xs!" onClick={onClose}>{t("guide.endTour")}</button>
            </div>
            <Segments done={index + 1} total={steps.length} label={t("guide.step", { n: index + 1, total: steps.length })} />
            <div aria-live="polite">
              <h2 id="guide-step" className="mt-4 text-base font-semibold">{t(`guide.t.${id}`)}</h2>
              <p id="guide-body" className="mt-1.5 text-sm text-pretty text-muted">{t(body, labels)}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              {index > 0 && <button className="btn-secondary" onClick={back}>{t("common.back")}</button>}
              <button ref={next} className="btn-primary" onClick={forward}>{t(index === steps.length - 1 ? "guide.finish" : "guide.next")}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

function TourEnd({ onClose, justDone }: { onClose: () => void; justDone: boolean }) {
  const { t } = useT();
  const labels = useLabels();
  const { p, open, goTo } = useGuide();
  const upNext = open.find((m) => m.id !== "tour");
  return (
    <div aria-live="polite">
      <div className="flex items-center gap-3">
        <DrawnCheck />
        <div>
          <h2 id="guide-step" className="text-base font-semibold">{t(justDone ? "guide.levelDone" : "guide.tourDone")}</h2>
          <p className="text-sm text-muted">{t(`guide.l.${p.levels[0].id}`)}{justDone && ` · +${t("guide.points", { n: p.levels[0].total })}`}</p>
        </div>
      </div>
      <p id="guide-body" className="mt-4 flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2.5 text-sm font-medium"><RankMark rank={p.rank} />{t("guide.newRank", { rank: t(`guide.r.${p.rank}`) })}</p>
      {upNext && (
        <div className="mt-4">
          <p className="eyebrow">{t("guide.upNext")}</p>
          <p className="mt-1 text-sm font-medium">{t(`guide.m.${upNext.id}`)}</p>
          <p className="mt-0.5 text-sm text-pretty text-muted">{t(`guide.m.${upNext.id}Body`, labels)}</p>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button className={upNext ? "btn-secondary" : "btn-primary"} onClick={onClose} autoFocus={!upNext}>{t(upNext ? "guide.later" : "common.close")}</button>
        {upNext && <button className="btn-primary" autoFocus onClick={() => { onClose(); goTo(upNext); }}>{t("guide.goThere")}</button>}
      </div>
    </div>
  );
}

/** Outlines the control a mission needs, until it is used or Escape is pressed. */
export function Pointer({ name, onDone }: { name: string; onDone: () => void }) {
  const { target } = useTarget(name);
  const latest = useRef(onDone);
  useEffect(() => { latest.current = onDone; });
  useEffect(() => {
    const click = (e: Event) => { if ((e.target as Element).closest?.(`[data-tour="${name}"]`)) latest.current(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") latest.current(); };
    document.addEventListener("pointerdown", click);
    document.addEventListener("focusin", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("focusin", click);
      document.removeEventListener("keydown", key);
    };
  }, [name]);
  if (!target) return null;
  const { top, left, width, height } = target.box;
  return <div aria-hidden className="guide-pointer" style={{ top: top - 4, left: left - 4, width: width + 8, height: height + 8 }} />;
}
