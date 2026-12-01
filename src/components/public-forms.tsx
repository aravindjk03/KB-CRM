"use client";

import { useState } from "react";

export function LeadCaptureForm({ slug, propertyId, referral, source = "website", cta = "Get a call back", compact }: { slug: string; propertyId?: string; referral?: string; source?: string; cta?: string; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  if (state === "done")
    return (
      <div className="rounded-xl bg-emerald-50 p-5 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
        <p className="font-semibold">Thank you! 🎉</p>
        <p className="mt-1 text-sm">We’ve sent you a WhatsApp and will call you in a few minutes.</p>
      </div>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setState("busy");
        setErr(null);
        const utm = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("utm_source") : null;
        try {
          const res = await fetch(`/api/public/leads/${slug}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: f.get("name"),
              phone: f.get("phone"),
              email: f.get("email") || null,
              intent: f.get("intent") || null,
              budgetMax: f.get("budget") ? Number(f.get("budget")) : null,
              locations: f.get("location") ? [String(f.get("location"))] : [],
              timeline: f.get("timeline") || null,
              notes: f.get("notes") || null,
              propertyId: propertyId ?? null,
              ref: referral ?? null,
              source: utm ? `${source}:${utm}`.slice(0, 60) : source,
              consent: f.get("consent") === "on",
              website: f.get("website"),
            }),
          });
          const j = await res.json();
          if (!res.ok) throw new Error(j.error || "Something went wrong");
          setState("done");
        } catch (x) {
          setErr(x instanceof Error ? x.message : String(x));
          setState("idle");
        }
      }}
    >
      <input name="name" required maxLength={120} placeholder="Your name" className="input" />
      <input name="phone" required maxLength={30} type="tel" placeholder="Mobile / WhatsApp number" className="input" />
      <input name="email" type="email" maxLength={200} placeholder="Email (optional)" className="input" />
      {!compact && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <select name="intent" className="input" defaultValue="buy"><option value="buy">Buy</option><option value="rent">Rent</option><option value="sell">Sell</option><option value="invest">Invest</option></select>
            <select name="timeline" className="input" defaultValue=""><option value="">When?</option><option>immediate</option><option>1-3 months</option><option>3-6 months</option><option>exploring</option></select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input name="location" maxLength={80} placeholder="Preferred area" className="input" />
            <input name="budget" type="number" min="0" placeholder="Max budget" className="input" />
          </div>
          <textarea name="notes" maxLength={1000} rows={2} placeholder="Anything else? (optional)" className="input" />
        </>
      )}
      <input name="website" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px]" aria-hidden />
      <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" defaultChecked required className="mt-0.5" /> I agree to be contacted by call, WhatsApp, SMS or email about my enquiry. I can reply STOP anytime.</label>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn-primary w-full py-3" disabled={state === "busy"}>{state === "busy" ? "Sending…" : cta}</button>
    </form>
  );
}

export function EmiCalculator({ price, currency }: { price: number; currency: string }) {
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(currency === "INR" ? 8.5 : 6.5);
  const [years, setYears] = useState(20);
  const [income, setIncome] = useState("");
  const loan = price * (1 - down / 100);
  const r = rate / 12 / 100;
  const n = years * 12;
  const emi = r ? (loan * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : loan / n;
  const fmt = (v: number) => new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
  const affordable = income ? emi <= Number(income) * 0.5 : null;
  return (
    <div className="space-y-3 text-sm">
      <label className="block">Down payment: <b>{down}%</b> ({fmt(price * (down / 100))})<input type="range" min={0} max={90} value={down} onChange={(e) => setDown(Number(e.target.value))} className="w-full" /></label>
      <label className="block">Interest rate: <b>{rate}%</b><input type="range" min={3} max={15} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" /></label>
      <label className="block">Tenure: <b>{years} years</b><input type="range" min={5} max={30} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full" /></label>
      <div className="rounded-lg bg-background p-3">
        <div className="text-muted">Estimated monthly EMI</div>
        <div className="text-2xl font-bold">{fmt(emi)}</div>
        <div className="text-xs text-muted">Loan amount {fmt(loan)} · total interest {fmt(emi * n - loan)}</div>
      </div>
      <label className="block">Your monthly income (to check eligibility)<input className="input mt-1" type="number" value={income} onChange={(e) => setIncome(e.target.value)} /></label>
      {affordable !== null && (
        <p className={affordable ? "text-emerald-600" : "text-amber-600"}>
          {affordable ? "✓ Looks affordable — most banks allow EMIs up to ~50% of income." : `This EMI is above ~50% of income. A loan of about ${fmt((Number(income) * 0.5 * (Math.pow(1 + r, n) - 1)) / (r * Math.pow(1 + r, n)))} may be easier to get approved.`}
        </p>
      )}
    </div>
  );
}
