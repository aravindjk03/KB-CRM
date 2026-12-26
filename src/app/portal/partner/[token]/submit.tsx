"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, message } from "@/components/client";
import { useT } from "@/i18n/client";

export function PartnerSubmit({ token }: { token: string }) {
  const { t } = useT();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        setMsg(null);
        setErr(null);
        setBusy(true);
        try {
          const r = await api<{ duplicate: boolean; message: string }>(`/api/portal/partner/${token}`, "POST", { name: f.get("name"), phone: f.get("phone"), email: f.get("email") || null, budgetMax: f.get("budget") ? Number(f.get("budget")) : null, locations: f.get("location") ? [f.get("location")] : [], notes: f.get("notes") || null });
          // the API answers in English; the three possible answers are translated here
          setMsg(r.duplicate ? t("portal.already") : r.message.includes("under your name") ? t("portal.done") : t("portal.pending"));
          form.reset();
          router.refresh();
        } catch (x) {
          setErr(message(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block"><span className="label">{t("portal.clientName")} *</span><input name="name" required className="input" /></label>
      <label className="block"><span className="label">{t("portal.clientPhone")} *</span><input name="phone" type="tel" required className="input" /></label>
      <label className="block"><span className="label">{t("leads.fEmail")}</span><input name="email" type="email" className="input" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">{t("portal.area")}</span><input name="location" className="input" /></label>
        <label className="block"><span className="label">{t("leads.fBudgetMax")}</span><input name="budget" type="number" min={0} className="input" /></label>
      </div>
      <label className="block"><span className="label">{t("common.notes")}</span><textarea name="notes" rows={2} className="input" /></label>
      <button className="btn-primary w-full" disabled={busy}>{busy ? t("common.working") : t("portal.register")}</button>
      {msg && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{msg}</p>}
      <ErrorText error={err} />
    </form>
  );
}
