"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorText, message } from "@/components/client";
import { moneyShort, sourceLabel } from "@/components/labels";
import { STAGES } from "@/lib/format";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { useStageChange } from "../leads/stage-change";

type L = { id: string; name: string; stage: string; score: number; budgetMax: number | null; dealValue: number | null; locations: string[]; source: string; heatScore: number; agent: string | null };

export function Board({ initial, currency }: { initial: L[]; currency: string }) {
  const { t } = useT();
  const { change, dialog } = useStageChange(currency);
  const [leads, setLeads] = useState(initial);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function move(id: string, stage: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    const place = (s: string) => setLeads((all) => all.map((l) => (l.id === id ? { ...l, stage: s } : l)));
    setErr(null);
    place(stage);
    try {
      if (!(await change(lead, stage))) place(lead.stage);
    } catch (e) {
      place(lead.stage);
      setErr(message(e));
    }
  }

  return (
    <>
      <ErrorText error={err} />
      {dialog}
      <div data-tour="pipeline-board" className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 md:mx-0 md:snap-none md:px-0" tabIndex={0} role="group" aria-label={t("pipeline.title")}>
        {STAGES.map((s) => {
          const col = leads.filter((l) => l.stage === s);
          const value = col.reduce((a, l) => a + (l.dealValue ?? l.budgetMax ?? 0), 0);
          return (
            <section
              key={s}
              aria-label={t(`stage.${s}` as Key)}
              className={`w-[82vw] max-w-72 shrink-0 snap-start rounded-lg border bg-foreground/[0.03] sm:w-60 ${over === s ? "border-foreground" : "border-border"}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s); }}
              onDragLeave={() => setOver(null)}
              onDrop={() => { setOver(null); if (dragging) void move(dragging, s); }}
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2.5">
                <h2 className="truncate font-sans text-sm font-semibold">{t(`stage.${s}` as Key)} <span className="ml-1 font-normal text-muted tabular-nums">{col.length}</span></h2>
                {value > 0 && <span className="shrink-0 text-xs text-muted tabular-nums">{moneyShort(value, currency)}</span>}
              </div>
              <div className="min-h-24 space-y-2 p-2">
                {col.map((l) => (
                  <div
                    key={l.id}
                    draggable
                    onDragStart={() => setDragging(l.id)}
                    onDragEnd={() => { setDragging(null); setOver(null); }}
                    className={`cursor-grab rounded-md border border-border bg-card p-2.5 text-sm hover:border-border-strong active:cursor-grabbing ${dragging === l.id ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/app/leads/${l.id}`} className="min-w-0 font-medium wrap-anywhere hover:underline">{l.name}</Link>
                      <span className={`shrink-0 tabular-nums ${l.score >= 75 ? "font-semibold" : "text-muted"}`} title={t("leads.colScore")}>{l.score}</span>
                    </div>
                    <div className="mt-0.5 flex justify-between gap-2 text-xs text-muted">
                      <span className="truncate">{l.locations[0] ?? sourceLabel(t, l.source)}</span>
                      {(l.dealValue ?? l.budgetMax) ? <span className="shrink-0 tabular-nums">{moneyShort((l.dealValue ?? l.budgetMax)!, currency)}</span> : null}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">{l.agent ?? t("common.unassigned")}{l.heatScore >= 3 && ` · ${t("leads.engaged")}`}</div>
                    <select
                      aria-label={t("pipeline.moveTo", { name: l.name })}
                      className="mt-2 min-h-10 w-full rounded-md border border-border bg-card px-2 text-xs text-muted md:min-h-7"
                      value={l.stage}
                      onChange={(e) => void move(l.id, e.target.value)}
                    >
                      {STAGES.map((x) => <option key={x} value={x}>{t(`stage.${x}` as Key)}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
