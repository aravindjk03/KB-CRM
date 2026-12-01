"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, ErrorText } from "@/components/client";
import { useT } from "@/i18n/client";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { t } = useT();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        setBusy(true);
        setErr(null);
        try {
          if (mode === "login") await api("/api/auth/login", "POST", f);
          else await api("/api/auth/signup", "POST", { ...f, demoData: f.demoData === "on", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
          router.push(next && next.startsWith("/app") ? next : "/app");
          router.refresh();
        } catch (x) {
          setErr(x instanceof Error ? x.message : String(x));
          setBusy(false);
        }
      }}
    >
      {mode === "signup" && (
        <>
          <div><label className="label">{t("auth.agencyName")}</label><input name="agencyName" required className="input" /></div>
          <div><label className="label">{t("auth.yourName")}</label><input name="name" required className="input" /></div>
          <div><label className="label">{t("auth.mobile")}</label><input name="phone" className="input" placeholder="+919876543210" /></div>
          <div>
            <label className="label">{t("auth.currency")}</label>
            <select name="currency" className="input" defaultValue="INR">{["INR", "USD", "AED", "GBP", "EUR", "AUD", "SGD"].map((c) => <option key={c}>{c}</option>)}</select>
          </div>
        </>
      )}
      <div><label className="label">{t("auth.email")}</label><input name="email" type="email" required className="input" autoComplete="email" /></div>
      <div><label className="label">{t("auth.password")}</label><input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} className="input" autoComplete={mode === "signup" ? "new-password" : "current-password"} /></div>
      {mode === "signup" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="demoData" defaultChecked /> {t("auth.loadDemo")}</label>}
      <ErrorText error={err} />
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? t("auth.wait") : mode === "login" ? t("auth.signIn") : t("auth.create")}</button>
    </form>
  );
}
