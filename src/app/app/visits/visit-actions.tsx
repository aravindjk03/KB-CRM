"use client";

import { api, ActionButton } from "@/components/client";
import { useT } from "@/i18n/client";
import { MapPin } from "lucide-react";

function position(): Promise<{ lat?: number; lng?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 8000 });
  });
}

export function VisitActions({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {status === "scheduled" && (
        <ActionButton action={async () => api(`/api/visits/${id}`, "PATCH", { status: "checked_in", ...(await position()) })}><MapPin className="h-4 w-4" />{t("visits.checkIn")}</ActionButton>
      )}
      <ActionButton className="btn-primary" action={() => api(`/api/visits/${id}`, "PATCH", { status: "completed" })}>{t("visits.completed")}</ActionButton>
      <ActionButton action={() => api(`/api/visits/${id}`, "PATCH", { status: "no_show" })}>{t("visits.noShow")}</ActionButton>
      <ActionButton className="btn-ghost" confirm="Cancel this visit?" action={() => api(`/api/visits/${id}`, "PATCH", { status: "cancelled" })}>{t("visits.cancel")}</ActionButton>
    </div>
  );
}
