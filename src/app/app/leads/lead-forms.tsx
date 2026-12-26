"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { api, ErrorText, Modal } from "@/components/client";
import { sourceLabel } from "@/components/labels";
import { useT } from "@/i18n/client";

export function NewLead() {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button data-tour="lead-new" className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden />{t("leads.new")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("leads.new")}>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            setErr(null);
            try {
              const r = await api<{ lead: { id: string } | null; duplicate: boolean; message?: string }>("/api/leads", "POST", {
                name: f.get("name"),
                phone: f.get("phone") || null,
                email: f.get("email") || null,
                source: f.get("source"),
                intent: f.get("intent") || null,
                budgetMax: f.get("budgetMax") ? Number(f.get("budgetMax")) : null,
                bedrooms: f.get("bedrooms") ? Number(f.get("bedrooms")) : null,
                locations: String(f.get("locations") || "").split(",").map((s) => s.trim()).filter(Boolean),
                timeline: f.get("timeline") || null,
                notes: f.get("notes") || null,
                consent: f.get("consent") === "on",
              });
              if (!r.lead) {
                setErr(r.message ?? t("leads.dupColleague"));
                return;
              }
              router.push(`/app/leads/${r.lead.id}${r.duplicate ? "?duplicate=1" : ""}`);
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block col-span-2"><span className="label">{t("leads.fName")} *</span><input name="name" required className="input" /></label>
          <label className="block"><span className="label">{t("leads.fPhone")}</span><input name="phone" type="tel" inputMode="tel" className="input" placeholder="+91 98765 43210" /></label>
          <label className="block"><span className="label">{t("leads.fEmail")}</span><input name="email" type="email" className="input" /></label>
          <label className="block">
            <span className="label">{t("leads.fSource")}</span>
            <select name="source" className="input">
              {["walkin", "phone", "website", "referral", "facebook", "instagram", "whatsapp", "portal:99acres", "portal:magicbricks", "portal:housing", "portal:zillow", "event", "other"].map((s) => <option key={s} value={s}>{sourceLabel(t, s)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">{t("leads.fIntent")}</span>
            <select name="intent" className="input"><option value="">{t("common.notSet")}</option>{(["buy", "rent", "sell", "invest"] as const).map((i) => <option key={i} value={i}>{t(`intent.${i}`)}</option>)}</select>
          </label>
          <label className="block"><span className="label">{t("leads.fBudgetMax")}</span><input name="budgetMax" type="number" min="0" className="input" /></label>
          <label className="block"><span className="label">{t("leads.fBedrooms")}</span><input name="bedrooms" type="number" min="0" className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("leads.fAreas")}</span><input name="locations" className="input" /></label>
          <label className="block col-span-2">
            <span className="label">{t("leads.fTimeline")}</span>
            <select name="timeline" className="input"><option value="">{t("common.notSet")}</option><option value="immediate">{t("pub.whenNow")}</option><option value="1-3 months">{t("pub.when13")}</option><option value="3-6 months">{t("pub.when36")}</option><option value="exploring">{t("pub.whenExploring")}</option></select>
          </label>
          <label className="block col-span-2"><span className="label">{t("common.notes")}</span><textarea name="notes" className="input" rows={2} /></label>
          <label className="col-span-2 flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" defaultChecked className="mt-0.5" /> {t("leads.consentStaff")}</label>
          <p className="col-span-2 text-xs text-muted">{t("leads.automationHint")}</p>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary mt-1 w-full" disabled={busy}>{busy ? t("common.working") : t("leads.create")}</button></div>
        </form>
      </Modal>
    </>
  );
}
