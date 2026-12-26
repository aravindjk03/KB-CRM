"use client";

import { useState } from "react";
import { api, ErrorText, message, useSaver } from "@/components/client";
import { useT } from "@/i18n/client";

/** Each switch with the model behind it; the first two and the duplicate finder work without training. */
const MODELS = [["intentActions", "intent"], ["autoExtract", null], ["winPredictor", "win"], ["bestCallTime", "calltime"], ["duplicateFinder", null], ["noShowPredictor", "noshow"], ["spamLearner", "spam"]] as const;
type Ml = Record<(typeof MODELS)[number][0], boolean>;

export function MlAutomations({ initial, canEdit, trained }: { initial: Ml; canEdit: boolean; trained: Record<string, string> }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [ml, setMl] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card">
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">{t("ml.title")}</h2><p className="mt-0.5 text-xs text-muted">{t("ml.sub")}</p></div>
      <ul className="divide-y divide-border">
        {MODELS.map(([k, kind]) => (
          <li key={k}>
            <label className="flex items-start gap-3 px-4 py-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit}
                checked={ml[k]}
                onChange={async (e) => {
                  const before = ml;
                  setErr(null);
                  setMl({ ...ml, [k]: e.target.checked });
                  try {
                    await api("/api/settings", "PATCH", { settings: { ml: { [k]: e.target.checked } } });
                  } catch (x) {
                    setMl(before);
                    setErr(message(x));
                  }
                }}
              />
              <span><span className="font-medium">{t(`ml.${k}`)}</span>{kind && <span className="block text-xs text-muted">{trained[kind] ? `${t("ml.trained")} ${trained[kind]}` : t("ml.notEnough")}</span>}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="border-t border-border px-4 py-3">
        <button className="btn-secondary" disabled={busy} onClick={() => save(() => api("/api/ml/train", "POST"), t("ml.done"))}>{busy ? t("common.working") : t("ml.trainNow")}</button>
        {status}
        <ErrorText error={err} />
      </div>
    </section>
  );
}
