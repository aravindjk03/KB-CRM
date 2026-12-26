"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { ProductMark } from "@/components/brand";
import { useT } from "@/i18n/client";
import { LOCALE } from "@/i18n";
import type { MissionView } from "@/lib/onboarding";
import { CountUp, RankMark, Segments } from "./parts";
import { useGuide, useLabels } from "./provider";

/** The whole programme on one page: rank and points, every level with its missions, and the certificate at the end. */
export function Programme({ name, org }: { name: string; org: string }) {
  const { t, lang } = useT();
  const { p, open, send, startTour, goTo } = useGuide();
  const [checking, setChecking] = useState(false);
  // The page shows live progress even when the tracker is hidden and not checking by itself
  useEffect(() => { void send({ action: "check" }); }, [send]);

  const day = (iso: string) => new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: "medium" }).format(new Date(iso));
  const missions = p.levels.flatMap((l) => l.missions);
  const tourDone = missions.some((m) => m.id === "tour" && m.doneAt);

  return (
    <div className="space-y-5">
      {p.complete && <Certificate name={name} org={org} date={day(p.completedAt!)} />}

      <section className="card grid lg:grid-cols-[1fr_auto]">
        <div className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div className="flex items-center gap-3">
              <RankMark rank={p.rank} className="h-9 w-9" />
              <div>
                <p className="text-xs text-muted">{t("guide.rank")}</p>
                <p className="font-display text-lg leading-tight font-semibold">{t(`guide.r.${p.rank}`)}</p>
              </div>
            </div>
            <p className="text-sm text-muted tabular-nums"><span className="text-xl font-semibold text-foreground"><CountUp value={p.points} /></span> / {t("guide.points", { n: p.total })}</p>
          </div>
          <div className="mt-4"><Segments done={missions.length - open.length} total={missions.length} label={t("guide.missionsOf", { n: missions.length - open.length, total: missions.length })} /></div>
          <ol className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:justify-between">
            {p.ladder.map((r) => (
              <li key={r} aria-current={r === p.rank ? "step" : undefined} className={`flex items-center gap-2 text-sm ${r === p.rank ? "font-semibold" : "text-muted"}`}><RankMark rank={r} className="h-4 w-4 shrink-0" />{t(`guide.r.${r}`)}</li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col justify-center gap-2 border-t border-border p-5 lg:w-72 lg:border-t-0 lg:border-l">
          {tourDone && <button className="btn-secondary" onClick={startTour}>{t("guide.replayTour")}</button>}
          {!p.complete && (p.dismissed || !p.started) && <button className="btn-secondary" onClick={() => void send({ action: "start" })}>{t("guide.showTracker")}</button>}
          {!p.complete && <button className="btn-secondary" disabled={checking} onClick={async () => { setChecking(true); await send({ action: "check" }); setChecking(false); }}>{t(checking ? "common.working" : "guide.check")}</button>}
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-5">
          {p.levels.map((l, i) => (
            <section key={l.id} className="card" aria-labelledby={`level-${l.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 border-b border-border px-5 py-4">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-xs text-muted">{t("guide.level", { n: i + 1, total: p.levels.length })}</p>
                  <h2 id={`level-${l.id}`} className="text-base font-semibold">{t(`guide.l.${l.id}`)}</h2>
                  <p className="mt-0.5 text-sm text-pretty text-muted">{t(`guide.l.${l.id}Body`)}</p>
                </div>
                <p className="text-sm text-muted tabular-nums">{t("guide.pointsOf", { n: l.points, total: l.total })}</p>
              </div>
              <ul className="divide-y divide-border">
                {l.missions.map((m) => <Mission key={m.id} m={m} next={m.id === open[0]?.id} done={m.doneAt ? day(m.doneAt) : null} steps={p.tour.steps.length} resume={p.tour.seen.length > 0} onGo={() => goTo(m)} />)}
              </ul>
            </section>
          ))}
        </div>
        <section className="card p-5">
          <h2 className="text-sm font-semibold">{t("guide.howTitle")}</h2>
          <p className="mt-2 text-sm text-pretty text-muted">{t("guide.howBody")}</p>
        </section>
      </div>
    </div>
  );
}

function Mission({ m, next, done, steps, resume, onGo }: { m: MissionView; next: boolean; done: string | null; steps: number; resume: boolean; onGo: () => void }) {
  const { t } = useT();
  const labels = useLabels();
  return (
    <li className="flex gap-3 px-5 py-4">
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${done ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-300 dark:bg-emerald-300 dark:text-navy" : next ? "border-2 border-brand" : "border-border-strong"}`}>
        {done && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h3 id={`mission-${m.id}`} className={`text-sm font-medium ${done ? "text-muted" : ""}`}>{t(`guide.m.${m.id}`)}</h3>
          {!done && <p className="mt-0.5 text-sm text-pretty text-muted">{t(`guide.m.${m.id}Body`, { ...labels, n: steps })}</p>}
          <p className="mt-1 text-xs text-muted tabular-nums">{t("guide.points", { n: m.points })} · {done ? t("guide.completedOn", { date: done }) : t("guide.todo")}</p>
        </div>
        {!done && <button className={`${next ? "btn-primary" : "btn-secondary"} shrink-0`} onClick={onGo} aria-describedby={`mission-${m.id}`}>{t(m.id !== "tour" ? "guide.goThere" : resume ? "guide.resumeTour" : "guide.start")}</button>}
      </div>
    </li>
  );
}

function Certificate({ name, org, date }: { name: string; org: string; date: string }) {
  const { t } = useT();
  const { p } = useGuide();
  const facts = [
    { label: t("guide.rank"), value: t(`guide.r.${p.rank}`) },
    { label: t("guide.certPoints"), value: p.points },
    { label: t("guide.certDate"), value: date },
  ];
  return (
    <section aria-labelledby="guide-cert" className="animate-in rounded-lg border border-border-strong bg-card p-2">
      <div className="rounded-md border border-border px-5 py-8 text-center sm:px-10 sm:py-10">
        <ProductMark className="mx-auto h-9 w-9" />
        <h2 id="guide-cert" className="mt-4 text-sm font-medium text-muted">{t("guide.certificate")}</h2>
        <p className="mt-3 font-display text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{name}</p>
        <p className="mx-auto mt-2 max-w-xl text-sm text-pretty text-muted">{t("guide.certBody", { org })}</p>
        <dl className="mx-auto mt-7 grid max-w-xl grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {facts.map((f) => <div key={f.label} className="flex items-center justify-between gap-3 px-3 py-3 sm:block"><dt className="text-xs text-muted">{f.label}</dt><dd className="text-sm font-semibold sm:mt-1">{f.value}</dd></div>)}
        </dl>
        <p className="mt-6 text-xs text-pretty text-muted">{t("brand.lockup")}. {t("guide.certNote")}</p>
      </div>
    </section>
  );
}
