"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/client";

type Briefing = { headline: string; priorities: { leadId: string; name?: string; action: string; why: string }[] };

export function Briefing({ aiReady }: { aiReady: boolean }) {
  const [data, setData] = useState<Briefing | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card bg-gradient-to-br from-brand/10 to-transparent p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">✨ AI daily briefing</h2>
          <p className="text-xs text-muted">Your leads, ranked by who to call first and why.</p>
        </div>
        <button
          className="btn-primary"
          disabled={busy || !aiReady}
          title={aiReady ? "" : "Connect AI in Settings → Integrations"}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              setData(await api<Briefing>("/api/ai/briefing"));
            } catch (e) {
              setErr(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Thinking…" : data ? "Refresh" : "Plan my day"}
        </button>
      </div>
      {!aiReady && <p className="mt-3 text-xs text-muted">Connect an Anthropic API key in <Link className="text-brand" href="/app/settings?tab=integrations">Settings → Integrations</Link> to enable AI features.</p>}
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      {data && (
        <div className="mt-4">
          <p className="mb-3 text-sm font-medium">{data.headline}</p>
          <ol className="space-y-2">
            {data.priorities.map((p, i) => (
              <li key={p.leadId} className="rounded-lg border border-border bg-card p-3 text-sm">
                <span className="mr-2 font-semibold text-brand">{i + 1}.</span>
                <Link href={`/app/leads/${p.leadId}`} className="font-medium hover:text-brand">{p.name}</Link> — {p.action}
                <div className="mt-1 text-xs text-muted">{p.why}</div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
