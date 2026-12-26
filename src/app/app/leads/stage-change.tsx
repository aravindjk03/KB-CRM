"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, message, useAsk } from "@/components/client";
import { STAGES } from "@/lib/format";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

type LeadLite = { id: string; dealValue: number | null; budgetMax: number | null };
/** Stored in English so reports group the same reason together whatever language the agent uses. */
export const LOST_REASONS = ["price", "location", "bought elsewhere", "not responding", "loan problem", "plans postponed", "other"];

/** Moves a lead to another stage, asking only for what that stage needs. Resolves to false when cancelled. */
export function useStageChange(currency: string) {
  const { t } = useT();
  const { ask, dialog } = useAsk();
  async function change(lead: LeadLite, stage: string) {
    const extra: Record<string, unknown> = {};
    if (stage === "CLOSED_WON" || stage === "BOOKED") {
      const a = await ask({
        title: t("stageMove.title", { stage: t(`stage.${stage}` as Key) }),
        fields: [{ name: "value", label: t("stageMove.value", { currency }), type: "number", initial: String(lead.dealValue ?? lead.budgetMax ?? "") }],
        ok: t("stageMove.ok"),
      });
      if (!a) return false;
      if (a.value) extra.dealValue = Math.round(Number(a.value));
    }
    if (stage === "CLOSED_LOST") {
      const a = await ask({
        title: t("stageMove.lostTitle"),
        fields: [
          { name: "reason", label: t("stageMove.reason"), options: LOST_REASONS.map((r) => ({ value: r, label: t(`lost.${r.replace(/ /g, "_")}` as Key) })) },
          { name: "detail", label: t("stageMove.detail") },
        ],
        ok: t("stageMove.lostOk"),
      });
      if (!a) return false;
      extra.lostReason = (a.reason === "other" && a.detail ? a.detail : a.detail ? `${a.reason} (${a.detail})` : a.reason).slice(0, 200);
    }
    await api(`/api/leads/${lead.id}`, "PATCH", { stage, ...extra });
    return true;
  }
  return { change, dialog };
}

export function StageSelect({ lead, stage, currency }: { lead: LeadLite; stage: string; currency: string }) {
  const { t } = useT();
  const router = useRouter();
  const { change, dialog } = useStageChange(currency);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <select
        aria-label={t("leads.colStage")}
        className="input w-full py-1.5! font-medium"
        value={stage}
        aria-busy={busy}
        onChange={async (e) => {
          const next = e.target.value;
          setErr(null);
          setBusy(true);
          try {
            if (await change(lead, next)) router.refresh();
          } catch (x) {
            setErr(message(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        {STAGES.map((s) => <option key={s} value={s}>{t(`stage.${s}` as Key)}</option>)}
      </select>
      <ErrorText error={err} />
      {dialog}
    </>
  );
}
