"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { useGuide } from "./provider";
import { RankMark } from "./parts";

/** Offered once, after the first sign-in. Escape is the same as "Skip for now". */
export function Welcome({ name, onSkip }: { name: string; onSkip: () => void }) {
  const { t } = useT();
  const { p, startTour } = useGuide();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onSkip} aria-labelledby="guide-welcome" className="animate-in m-auto w-[calc(100vw-2rem)] max-w-lg rounded-lg border border-border bg-card p-0 text-foreground shadow-[var(--shadow-lg)] backdrop:bg-navy/60">
      <div className="p-6 sm:p-7">
        <p className="eyebrow">{t("guide.title")}</p>
        <h2 id="guide-welcome" className="mt-2 text-xl font-semibold tracking-tight text-balance">{t("guide.welcomeTitle", { name })}</h2>
        <p className="mt-2 text-sm text-pretty text-muted">{t("guide.welcomeBody")}</p>
        <ol className="mt-5 divide-y divide-border rounded-md border border-border">
          {p.levels.map((l, i) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-3">
              <RankMark rank={p.ladder[i + 1]} />
              <span className="min-w-0 flex-1 text-sm font-medium">{t(`guide.l.${l.id}`)}</span>
              <span className="text-xs text-muted tabular-nums">{t("guide.points", { n: l.total })}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-3 border-t border-border bg-background px-6 py-4 sm:flex-row-reverse sm:items-center sm:px-7">
        <button className="btn-primary" onClick={startTour} autoFocus>{t("guide.start")}</button>
        <button className="btn-secondary" onClick={onSkip}>{t("guide.skipNow")}</button>
        <p className="text-xs text-pretty text-muted sm:mr-auto sm:max-w-52">{t("guide.welcomeNote")}</p>
      </div>
    </dialog>
  );
}
