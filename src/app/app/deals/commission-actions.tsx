"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/client";
import { useT } from "@/i18n/client";

export function CommissionActions({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next = status === "pending" ? "approved" : status === "approved" ? "paid" : null;
  if (!next) return null;
  return (
    <button
      className="btn-ghost px-2 py-1 text-xs"
      disabled={busy}
      onClick={async () => {
        if (next === "paid" && !window.confirm(t("comm.confirmPaid"))) return;
        setBusy(true);
        try {
          await api(`/api/commissions/${id}`, "PATCH", { status: next });
          router.refresh();
        } catch (x) {
          window.alert(x instanceof Error ? x.message : String(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      {next === "approved" ? t("comm.approve") : t("comm.markPaid")}
    </button>
  );
}
