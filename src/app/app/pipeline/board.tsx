"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/client";
import { STAGES, money } from "@/lib/format";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { Flame, TrendingUp } from "lucide-react";

type L = { id: string; name: string; stage: string; score: number; budgetMax: number | null; dealValue: number | null; locations: string[]; source: string; heatScore: number };

export function Board({ initial, currency }: { initial: L[]; currency: string }) {
  const { t } = useT();
  const [leads, setLeads] = useState(initial);
  const [dragging, setDragging] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function move(id: string, stage: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    const extra: Record<string, unknown> = {};
    if (stage === "CLOSED_WON" || stage === "BOOKED") {
      const v = window.prompt(t("pipeline.dealValue"), String(lead.dealValue ?? lead.budgetMax ?? ""));
      if (v) extra.dealValue = Number(v.replace(/\D/g, ""));
    }
    if (stage === "CLOSED_LOST") {
      const r = window.prompt(t("pipeline.lostWhy"));
      if (r === null) return;
      extra.lostReason = r;
    }
    const prev = leads;
    setLeads(leads.map((l) => (l.id === id ? { ...l, stage } : l)));
    try {
      await api(`/api/leads/${id}`, "PATCH", { stage, ...extra });
    } catch (e) {
      setLeads(prev);
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      {err && <p className="mb-2 text-sm text-red-700 dark:text-red-300">{err}</p>}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 md:mx-0 md:snap-none md:px-0">
        {STAGES.map((s) => {
          const col = leads.filter((l) => l.stage === s);
          const value = col.reduce((a, l) => a + (l.dealValue ?? l.budgetMax ?? 0), 0);
          return (
            <div
              key={s}
              className="w-[82vw] max-w-72 shrink-0 snap-start rounded-xl bg-stone-100/70 p-2 ring-1 ring-border sm:w-64 dark:bg-white/5"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragging && move(dragging, s)}
            >
              <div className="mb-2 px-1">
                <div className="flex items-center justify-between text-sm font-semibold"><span className="truncate">{t(`stage.${s}` as Key)}</span><span className="rounded-full bg-card px-2 text-xs text-muted ring-1 ring-border">{col.length}</span></div>
                <div className="text-[11px] text-muted">{money(value, currency)}</div>
              </div>
              <div className="min-h-24 space-y-2">
                {col.map((l) => (
                  <div
                    key={l.id}
                    draggable
                    onDragStart={() => setDragging(l.id)}
                    onDragEnd={() => setDragging(null)}
                    className="cursor-grab rounded-lg border border-border bg-card p-3 text-sm shadow-[var(--shadow-sm)] transition hover:-translate-y-px hover:border-brand-tint hover:shadow-[var(--shadow-md)] active:cursor-grabbing"
                  >
                    <Link href={`/app/leads/${l.id}`} className="font-medium hover:text-brand">{l.name}</Link>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted">
                      <span className="truncate">{l.locations[0] ?? l.source}</span>
                      <span className={`inline-flex items-center gap-1 ${l.score >= 75 ? "font-semibold text-rose-700 dark:text-rose-300" : ""}`}>{l.score >= 75 && <Flame className="h-3 w-3" />}{l.score}{l.heatScore >= 3 && <TrendingUp className="h-3 w-3 text-emerald-700 dark:text-emerald-300" />}</span>
                    </div>
                    <select
                      aria-label="Move to stage"
                      className="mt-2 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs md:hidden"
                      value={l.stage}
                      onChange={(e) => move(l.id, e.target.value)}
                    >
                      {STAGES.map((x) => <option key={x} value={x}>{t(`stage.${x}` as Key)}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
