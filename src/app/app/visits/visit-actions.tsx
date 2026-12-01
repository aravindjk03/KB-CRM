"use client";

import { api, ActionButton } from "@/components/client";

function position(): Promise<{ lat?: number; lng?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 8000 });
  });
}

export function VisitActions({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "scheduled" && (
        <ActionButton action={async () => api(`/api/visits/${id}`, "PATCH", { status: "checked_in", ...(await position()) })}>📍 Check in</ActionButton>
      )}
      <ActionButton className="btn-primary" action={() => api(`/api/visits/${id}`, "PATCH", { status: "completed" })}>Completed</ActionButton>
      <ActionButton action={() => api(`/api/visits/${id}`, "PATCH", { status: "no_show" })}>No-show</ActionButton>
      <ActionButton className="btn-ghost" confirm="Cancel this visit?" action={() => api(`/api/visits/${id}`, "PATCH", { status: "cancelled" })}>Cancel</ActionButton>
    </div>
  );
}
