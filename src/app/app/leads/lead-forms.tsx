"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";

export function NewLead() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>+ New lead</button>
      <Modal open={open} onClose={() => setOpen(false)} title="New lead">
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            setErr(null);
            try {
              const r = await api<{ lead: { id: string }; duplicate: boolean }>("/api/leads", "POST", {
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
              });
              router.push(`/app/leads/${r.lead.id}${r.duplicate ? "?duplicate=1" : ""}`);
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="col-span-2"><label className="label">Name *</label><input name="name" required className="input" /></div>
          <div><label className="label">Phone / WhatsApp</label><input name="phone" className="input" placeholder="+91 98765 43210" /></div>
          <div><label className="label">Email</label><input name="email" type="email" className="input" /></div>
          <div>
            <label className="label">Source</label>
            <select name="source" className="input">
              {["walkin", "phone", "website", "referral", "facebook", "instagram", "whatsapp", "portal:99acres", "portal:magicbricks", "portal:housing", "portal:zillow", "event", "other"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Intent</label>
            <select name="intent" className="input"><option value="">—</option><option value="buy">Buy</option><option value="rent">Rent</option><option value="sell">Sell</option><option value="invest">Invest</option></select>
          </div>
          <div><label className="label">Max budget</label><input name="budgetMax" type="number" min="0" className="input" /></div>
          <div><label className="label">Bedrooms</label><input name="bedrooms" type="number" min="0" className="input" /></div>
          <div className="col-span-2"><label className="label">Preferred areas (comma separated)</label><input name="locations" className="input" /></div>
          <div className="col-span-2">
            <label className="label">Timeline</label>
            <select name="timeline" className="input"><option value="">—</option><option>immediate</option><option>1-3 months</option><option>3-6 months</option><option>exploring</option></select>
          </div>
          <div className="col-span-2"><label className="label">Notes</label><textarea name="notes" className="input" rows={2} /></div>
          <p className="col-span-2 text-xs text-muted">Saving starts the instant follow-up: WhatsApp/email welcome and an AI call (if enabled in Automations).</p>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Create lead"}</button></div>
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
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>Import CSV</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Import leads from CSV / Excel export">
        <p className="mb-3 text-sm text-muted">Columns recognised: <code>name, phone, email, source, budget, location, notes</code>. Duplicates (same phone/email) are merged. Imported leads are not auto-contacted.</p>
        <input
          type="file"
          accept=".csv,text/csv"
          className="input"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setErr(null);
            setResult("Importing…");
            try {
              const rows = parseCsv(await file.text());
              const r = await api<{ created: number; duplicates: number; failed: number }>("/api/leads/import", "POST", { rows });
              setResult(`Imported ${r.created} new, merged ${r.duplicates} duplicates, ${r.failed} skipped.`);
              router.refresh();
            } catch (x) {
              setResult(null);
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        />
        {result && <p className="mt-3 text-sm">{result}</p>}
        <ErrorText error={err} />
      </Modal>
    </>
  );
}
