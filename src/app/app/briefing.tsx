"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ErrorText, message } from "@/components/client";
import { LINK } from "@/components/ui";
import { useT } from "@/i18n/client";

type Briefing = { headline: string; priorities: { leadId: string; name?: string; action: string; why: string }[] };

export function Briefing({ aiReady }: { aiReady: boolean }) {
  const { t } = useT();
  const [data, setData] = useState<Briefing | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card mt-4 px-4 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{t("dash.briefingTitle")}</h2>
          <p className="text-xs text-muted">{aiReady ? t("dash.briefingSub") : <>{t("dash.connectAi")} <Link className={LINK} href="/app/settings?tab=integrations">{t("dash.openIntegrations")}</Link></>}</p>
        </div>
        {aiReady && (
          <button
            className="btn-secondary shrink-0"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                setData(await api<Briefing>("/api/ai/briefing"));
              } catch (e) {
                setErr(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t("common.working") : data ? t("dash.refresh") : t("dash.planDay")}
          </button>
        )}
      </div>
      <ErrorText error={err} />
      {data && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="mb-2 text-sm font-medium">{data.headline}</p>
          <ol className="list-decimal divide-y divide-border pl-5 text-sm marker:text-muted">
            {data.priorities.map((p) => (
              <li key={p.leadId} className="py-2">
                <Link href={`/app/leads/${p.leadId}`} className={LINK}>{p.name}</Link>: {p.action}
                <div className="text-xs text-muted">{p.why}</div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
