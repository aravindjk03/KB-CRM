"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Upload } from "lucide-react";
import { api, ErrorText, Modal } from "@/components/client";
import { useT } from "@/i18n/client";

export function NewLead() {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("leads.new")}</button>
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
          <label className="block"><span className="label">{t("leads.fPhone")}</span><input name="phone" className="input" placeholder="+91 98765 43210" /></label>
          <label className="block"><span className="label">{t("leads.fEmail")}</span><input name="email" type="email" className="input" /></label>
          <label className="block">
            <span className="label">{t("leads.fSource")}</span>
            <select name="source" className="input">
              {["walkin", "phone", "website", "referral", "facebook", "instagram", "whatsapp", "portal:99acres", "portal:magicbricks", "portal:housing", "portal:zillow", "event", "other"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">{t("leads.fIntent")}</span>
            <select name="intent" className="input"><option value="">—</option>{(["buy", "rent", "sell", "invest"] as const).map((i) => <option key={i} value={i}>{t(`intent.${i}`)}</option>)}</select>
          </label>
          <label className="block"><span className="label">{t("leads.fBudgetMax")}</span><input name="budgetMax" type="number" min="0" className="input" /></label>
          <label className="block"><span className="label">{t("leads.fBedrooms")}</span><input name="bedrooms" type="number" min="0" className="input" /></label>
          <label className="block col-span-2"><span className="label">{t("leads.fAreas")}</span><input name="locations" className="input" /></label>
          <label className="block col-span-2">
            <span className="label">{t("leads.fTimeline")}</span>
            <select name="timeline" className="input"><option value="">—</option><option value="immediate">{t("pub.whenNow")}</option><option value="1-3 months">{t("pub.when13")}</option><option value="3-6 months">{t("pub.when36")}</option><option value="exploring">{t("pub.whenExploring")}</option></select>
          </label>
          <label className="block col-span-2"><span className="label">{t("common.notes")}</span><textarea name="notes" className="input" rows={2} /></label>
          <label className="col-span-2 flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" defaultChecked className="mt-0.5" /> {t("leads.consentStaff")}</label>
          <p className="col-span-2 text-xs text-muted">{t("leads.automationHint")}</p>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full" disabled={busy}>{busy ? t("common.working") : t("leads.create")}</button></div>
        </form>
      </Modal>
    </>
  );
}

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((x) => x.trim())) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim())) rows.push(cur);
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

export function ImportLeads() {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<{ row: number; error: string }[]>([]);
  const [allConsented, setAllConsented] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}><Upload className="h-4 w-4" />{t("leads.import")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("leads.import")}>
        <p className="mb-3 text-sm text-muted">{t("leads.importHint")}</p>
        <label className="mb-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={allConsented} onChange={(e) => setAllConsented(e.target.checked)} /><span>{t("leads.importConsent")}</span></label>
        <input
          type="file"
          accept=".csv,text/csv"
          className="input"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setErr(null);
            setRowErrors([]);
            setResult("Importing…");
            try {
              const rows = parseCsv(await file.text());
              const r = await api<{ created: number; duplicates: number; failed: number; errors: { row: number; error: string }[]; stopped: boolean }>("/api/leads/import", "POST", { rows, allConsented });
              setResult(`Imported ${r.created} new, merged ${r.duplicates} duplicates, ${r.failed} skipped.${r.stopped ? " Stopped: plan limit reached." : ""}`);
              setRowErrors(r.errors ?? []);
              router.refresh();
            } catch (x) {
              setResult(null);
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        />
        {result && <p className="mt-3 text-sm">{result}</p>}
        {rowErrors.length > 0 && (
          <ul className="mt-2 max-h-40 overflow-y-auto rounded bg-background p-2 text-xs text-muted">
            {rowErrors.map((x) => <li key={x.row}>Row {x.row}: {x.error}</li>)}
          </ul>
        )}
        <ErrorText error={err} />
      </Modal>
    </>
  );
}
