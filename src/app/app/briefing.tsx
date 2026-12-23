"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "@/components/client";
import { useT } from "@/i18n/client";

type Briefing = { headline: string; priorities: { leadId: string; name?: string; action: string; why: string }[] };

export function Briefing({ aiReady }: { aiReady: boolean }) {
  const { t } = useT();
  const [data, setData] = useState<Briefing | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card overflow-hidden border-l-4 border-l-[var(--brand)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-brand" />{t("dash.briefingTitle")}</h2>
          <p className="text-xs text-muted">{t("dash.briefingSub")}</p>
        </div>
        <button
          className="btn-primary"
          disabled={busy || !aiReady}
          title={aiReady ? "" : t("dash.connectAi")}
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
          {busy ? t("dash.thinking") : data ? t("dash.refresh") : t("dash.planDay")}
        </button>
      </div>
      {!aiReady && <p className="mt-3 text-xs text-muted"><Link className="text-brand" href="/app/settings?tab=integrations">{t("dash.connectAi")}</Link></p>}
      {err && <p className="mt-3 text-sm text-red-700 dark:text-red-300">{err}</p>}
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
