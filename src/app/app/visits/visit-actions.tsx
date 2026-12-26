"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Menu, message, useAsk } from "@/components/client";
import { useT } from "@/i18n/client";

function position(): Promise<{ lat?: number; lng?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 8000 });
  });
}

/** The next likely step is the visible button; the rest is in the menu. */
export function VisitActions({ id, status, overdue = false }: { id: string; status: string; overdue?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function set(next: string) {
    if (next === "cancelled" && !(await ask({ title: t("visits.cancelTitle"), body: t("visits.cancelBody"), ok: t("visits.cancelOk"), dismiss: t("visits.keep"), danger: true }))) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/visits/${id}`, "PATCH", { status: next, ...(next === "checked_in" ? await position() : {}) });
      router.refresh();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  const scheduled = status === "scheduled" && !overdue;
  return (
    <div>
      <div className="flex gap-2">
        <button className="btn-secondary" disabled={busy} onClick={() => set(scheduled ? "checked_in" : "completed")}>{busy ? t("common.working") : scheduled ? t("visits.checkIn") : t("visits.markCompleted")}</button>
        <Menu
          items={[
            ...(scheduled ? [{ label: t("visits.markCompleted"), onSelect: () => void set("completed") }] : []),
            { label: t("visits.noShow"), onSelect: () => void set("no_show") },
            { label: t("visits.cancelTitle"), onSelect: () => void set("cancelled"), danger: true },
          ]}
        />
      </div>
      <ErrorText error={err} />
      {dialog}
    </div>
  );
}
