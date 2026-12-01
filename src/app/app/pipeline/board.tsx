"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/client";
import { STAGES, STAGE_LABEL, money } from "@/lib/format";

type L = { id: string; name: string; stage: string; score: number; budgetMax: number | null; dealValue: number | null; locations: string[]; source: string; heatScore: number };

export function Board({ initial, currency }: { initial: L[]; currency: string }) {
  const [leads, setLeads] = useState(initial);
  const [dragging, setDragging] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function move(id: string, stage: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    const extra: Record<string, unknown> = {};
    if (stage === "CLOSED_WON" || stage === "BOOKED") {
      const v = window.prompt("Deal value?", String(lead.dealValue ?? lead.budgetMax ?? ""));
      if (v) extra.dealValue = Number(v.replace(/\D/g, ""));
    }
    if (stage === "CLOSED_LOST") {
      const r = window.prompt("Why was it lost? (price, location, bought elsewhere, not responding…)");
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
      {err && <p className="mb-2 text-sm text-red-600">{err}</p>}
      <div className="flex gap-3 overflow-x-auto pb-4">
        {STAGES.map((s) => {
          const col = leads.filter((l) => l.stage === s);
          const value = col.reduce((a, l) => a + (l.dealValue ?? l.budgetMax ?? 0), 0);
          return (
            <div
              key={s}
              className="w-64 shrink-0 rounded-xl bg-card/60 p-2 ring-1 ring-border"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragging && move(dragging, s)}
            >
              <div className="mb-2 px-1">
                <div className="flex items-center justify-between text-sm font-semibold"><span>{STAGE_LABEL[s]}</span><span className="text-muted">{col.length}</span></div>
                <div className="text-[11px] text-muted">{money(value, currency)}</div>
              </div>
              <div className="min-h-24 space-y-2">
                {col.map((l) => (
                  <div
                    key={l.id}
                    draggable
                    onDragStart={() => setDragging(l.id)}
                    onDragEnd={() => setDragging(null)}
                    className="cursor-grab rounded-lg border border-border bg-card p-3 text-sm shadow-sm active:cursor-grabbing"
                  >
                    <Link href={`/app/leads/${l.id}`} className="font-medium hover:text-brand">{l.name}</Link>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted">
                      <span className="truncate">{l.locations[0] ?? l.source}</span>
                      <span className={l.score >= 75 ? "font-semibold text-red-600" : ""}>{l.score >= 75 ? "🔥" : ""}{l.score}{l.heatScore >= 3 ? " 📈" : ""}</span>
                    </div>
                    <select
                      aria-label="Move to stage"
                      className="mt-2 w-full rounded border border-border bg-background px-1 py-0.5 text-xs md:hidden"
                      value={l.stage}
                      onChange={(e) => move(l.id, e.target.value)}
                    >
                      {STAGES.map((x) => <option key={x} value={x}>{STAGE_LABEL[x]}</option>)}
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
