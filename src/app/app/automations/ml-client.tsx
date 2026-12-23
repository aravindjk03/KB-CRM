"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Cpu } from "lucide-react";
import { api, ErrorText } from "@/components/client";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

const KEYS = ["intentActions", "autoExtract", "winPredictor", "bestCallTime", "duplicateFinder", "noShowPredictor", "spamLearner"] as const;
type Ml = Record<(typeof KEYS)[number], boolean>;

export function MlAutomations({ initial, canEdit, models }: { initial: Ml; canEdit: boolean; models: { kind: string; trainedAt: string; metrics: Record<string, unknown> | null }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [ml, setMl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const status = (kind: string) => models.find((m) => m.kind === kind);
  return (
    <section className="card mb-8 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Cpu className="h-4 w-4 text-brand" />{t("ml.title")}</h2>
          <p className="mt-1 max-w-2xl text-xs text-muted">{t("ml.sub")}</p>
        </div>
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const r = await api<{ ms: number }>("/api/ml/train", "POST");
              setMsg(`Completed in ${r.ms} ms`);
              router.refresh();
            } catch (e) {
              setErr(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? t("common.working") : t("ml.trainNow")}
        </button>
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        {KEYS.map((k) => (
          <label key={k} className="flex items-start gap-3 rounded-md border border-border p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              disabled={!canEdit}
              checked={ml[k]}
              onChange={async (e) => {
                const next = { ...ml, [k]: e.target.checked };
                setMl(next);
                try {
                  await api("/api/settings", "PATCH", { settings: { ml: { [k]: e.target.checked } } });
                } catch (x) {
                  setMl(ml);
                  setErr(x instanceof Error ? x.message : String(x));
                }
              }}
            />
            <span>{t(`ml.${k}` as Key)}</span>
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {["intent", "win", "noshow", "spam", "calltime"].map((kind) => {
          const m = status(kind);
          return <span key={kind}>{kind}: {m ? `${t("ml.trained")} ${new Date(m.trainedAt).toLocaleDateString()}` : t("ml.notEnough")}</span>;
        })}
        {msg && <span className="text-emerald-700 dark:text-emerald-300">{msg}</span>}
      </div>
      <ErrorText error={err} />
    </section>
  );
}
