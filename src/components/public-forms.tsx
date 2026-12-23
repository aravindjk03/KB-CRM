"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useT } from "@/i18n/client";

export function LeadCaptureForm({ slug, propertyId, referral, source = "website", cta, compact }: { slug: string; propertyId?: string; referral?: string; source?: string; cta?: string; compact?: boolean }) {
  const { t, lang } = useT();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  if (state === "done")
    return (
      <div className="rounded-lg bg-emerald-50 p-5 text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900">
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />{t("pub.thanks")}</p>
        <p className="mt-1 text-sm">{t("pub.thanksSub")}</p>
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
              language: f.get("language") || lang,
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
      <input name="name" required maxLength={120} aria-label={t("pub.name")} placeholder={t("pub.name")} className="input" />
      <input name="phone" required maxLength={30} type="tel" aria-label={t("pub.mobile")} placeholder={t("pub.mobile")} className="input" />
      <input name="email" type="email" maxLength={200} aria-label={t("pub.emailOpt")} placeholder={t("pub.emailOpt")} className="input" />
      <label className="block"><span className="label">{t("pub.prefLang")}</span>
        <select name="language" defaultValue={lang} className="input"><option value="en">English</option><option value="hi">हिन्दी (Hindi)</option><option value="ta">தமிழ் (Tamil)</option></select>
      </label>
      {!compact && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <select name="intent" aria-label={t("leads.fIntent")} className="input" defaultValue="buy">{(["buy", "rent", "sell", "invest"] as const).map((i) => <option key={i} value={i}>{t(`intent.${i}`)}</option>)}</select>
            <select name="timeline" aria-label={t("pub.when")} className="input" defaultValue=""><option value="">{t("pub.when")}</option><option value="immediate">{t("pub.whenNow")}</option><option value="1-3 months">{t("pub.when13")}</option><option value="3-6 months">{t("pub.when36")}</option><option value="exploring">{t("pub.whenExploring")}</option></select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input name="location" maxLength={80} aria-label={t("pub.area")} placeholder={t("pub.area")} className="input" />
            <input name="budget" type="number" min="0" aria-label={t("pub.budget")} placeholder={t("pub.budget")} className="input" />
          </div>
          <textarea name="notes" maxLength={1000} rows={2} aria-label={t("pub.more")} placeholder={t("pub.more")} className="input" />
        </>
      )}
      <input name="website" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px]" aria-hidden />
      <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" defaultChecked required className="mt-0.5" /> {t("pub.consent")}</label>
      {err && <p className="text-sm text-red-700 dark:text-red-300">{err}</p>}
      <button className="btn-primary w-full py-3" disabled={state === "busy"}>{state === "busy" ? t("pub.sending") : cta ?? t("pub.callBack")}</button>
    </form>
  );
}

export function EmiCalculator({ price, currency }: { price: number; currency: string }) {
  const { t } = useT();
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
      <label className="block">{t("pub.down")}: <b>{down}%</b> ({fmt(price * (down / 100))})<input type="range" min={0} max={90} value={down} onChange={(e) => setDown(Number(e.target.value))} className="w-full" /></label>
      <label className="block">{t("pub.rate")}: <b>{rate}%</b><input type="range" min={3} max={15} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" /></label>
      <label className="block">{t("pub.tenure")}: <b>{t("pub.years", { n: years })}</b><input type="range" min={5} max={30} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full" /></label>
      <div className="rounded-md bg-background p-3 ring-1 ring-border">
        <div className="text-muted">{t("pub.emi")}</div>
        <div className="text-2xl font-bold">{fmt(emi)}</div>
        <div className="text-xs text-muted">{t("pub.loanAmt", { a: fmt(loan), b: fmt(emi * n - loan) })}</div>
      </div>
      <label className="block">{t("pub.income")}<input className="input mt-1" type="number" value={income} onChange={(e) => setIncome(e.target.value)} /></label>
      {affordable !== null && (
        <p className={affordable ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}>
          {affordable ? `✓ ${t("pub.affordable")}` : t("pub.notAffordable", { a: fmt((Number(income) * 0.5 * (Math.pow(1 + r, n) - 1)) / (r * Math.pow(1 + r, n))) })}
        </p>
      )}
    </div>
  );
}
