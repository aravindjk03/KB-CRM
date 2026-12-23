"use client";

import { useState } from "react";
import { api, ErrorText } from "@/components/client";
import { useT } from "@/i18n/client";
import { Sparkles } from "lucide-react";

type Result = { answer: string; total: number; table: { label: string; value: number }[]; list: { id: string; name: string; stage: string }[]; spec: { explanation: string } };

const EXAMPLES = [
  "How many leads did we get from Facebook last month?",
  "Which agent closed the most revenue this year?",
  "Leads by source this quarter",
  "How many hot leads (score above 75) are still in negotiation?",
];

export function AskData() {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [r, setR] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function ask(question: string) {
    setQ(question);
    setBusy(true);
    setErr(null);
    try {
      setR(await api<Result>("/api/ai/ask", "POST", { question }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const max = r ? Math.max(1, ...r.table.map((t) => t.value)) : 1;
  return (
    <section className="card border-l-4 border-l-[var(--brand)] p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-brand" />{t("insights.ask")}</h2>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) ask(q); }}>
        <input aria-label={t("insights.askPh")} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("insights.askPh")} />
        <button className="btn-primary shrink-0" disabled={busy}>{busy ? t("dash.thinking") : t("insights.askBtn")}</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1">{EXAMPLES.map((x) => <button key={x} className="rounded-full border border-border px-2 py-0.5 text-xs text-muted hover:text-brand" onClick={() => ask(x)}>{x}</button>)}</div>
      <ErrorText error={err} />
      {r && (
        <div className="mt-4">
          <p className="text-base font-medium">{r.answer}</p>
          <p className="mt-1 text-xs text-muted">{r.spec.explanation}</p>
          {r.table.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {r.table.slice(0, 15).map((t) => (
                <div key={t.label} className="flex items-center gap-2 text-sm">
                  <span className="w-36 shrink-0 truncate text-muted">{t.label}</span>
                  <span className="h-2 flex-1 rounded-full bg-background"><span className="block h-2 rounded-full bg-brand" style={{ width: `${(t.value / max) * 100}%` }} /></span>
                  <span className="w-20 text-right tabular-nums">{t.value.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
          {r.list.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm">{r.list.slice(0, 20).map((l) => <li key={l.id}>{l.name} <span className="text-muted">({l.stage})</span></li>)}</ul>}
        </div>
      )}
    </section>
  );
}
