"use client";

import { api, ActionButton } from "@/components/client";
import { useT } from "@/i18n/client";

export function CommissionActions({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const next = status === "pending" ? "approved" : status === "approved" ? "paid" : null;
  if (!next) return null;
  return (
    <ActionButton className="btn-secondary" confirm={next === "paid" ? t("comm.confirmPaid") : undefined} action={() => api(`/api/commissions/${id}`, "PATCH", { status: next })}>
      {next === "approved" ? t("comm.approve") : t("comm.markPaid")}
    </ActionButton>
  );
}
