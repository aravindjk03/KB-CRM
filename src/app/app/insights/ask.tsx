"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ErrorText, message } from "@/components/client";
import { label } from "@/components/labels";
import { Bars, LINK } from "@/components/ui";
import { useT } from "@/i18n/client";

type Result = { answer: string; total: number; table: { label: string; value: number }[]; list: { id: string; name: string; stage: string }[]; spec: { explanation: string } };

const EXAMPLES = ["insights.ex1", "insights.ex2", "insights.ex3", "insights.ex4"] as const;

export function AskData({ ready }: { ready: boolean }) {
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
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold">{t("insights.ask")}</h2>
      {!ready ? <p className="mt-1 text-sm text-muted">{t("dash.connectAi")} <Link className={LINK} href="/app/settings?tab=integrations">{t("dash.openIntegrations")}</Link></p> : (
        <>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void ask(q); }}>
            <input aria-label={t("insights.askPh")} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("insights.askPh")} />
            <button className="btn-primary shrink-0" disabled={busy}>{busy ? t("common.working") : t("insights.askBtn")}</button>
          </form>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">{EXAMPLES.map((k) => <li key={k}><button className="min-h-6 text-left text-muted underline decoration-border-strong underline-offset-4 hover:text-foreground" onClick={() => ask(t(k))}>{t(k)}</button></li>)}</ul>
        </>
      )}
      <ErrorText error={err} />
      {r && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-base font-medium">{r.answer}</p>
          <p className="mt-1 mb-3 text-xs text-muted">{r.spec.explanation}</p>
          {r.table.length > 0 && <Bars rows={r.table.slice(0, 15).map((x) => ({ key: x.label, label: x.label, value: x.value, text: x.value.toLocaleString("en-IN") }))} />}
          {r.list.length > 0 && <ul className="mt-3 divide-y divide-border text-sm">{r.list.slice(0, 20).map((l) => <li key={l.id} className="flex justify-between gap-3 py-2"><Link href={`/app/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link><span className="text-muted">{label(t, "stage", l.stage)}</span></li>)}</ul>}
        </div>
      )}
    </section>
  );
}
