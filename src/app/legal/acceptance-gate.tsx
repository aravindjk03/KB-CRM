"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProductLockup } from "@/components/brand";
import { api } from "@/components/client";
import { LanguageSwitcher, useT } from "@/i18n/client";
import { LegalConsentCheckbox } from "./consent-checkbox";

/** Shown instead of the app until a signed-in person accepts the current legal documents. */
export function AcceptanceGate({ version, forAgency, email, children }: { version: string; forAgency: boolean; email: string; children?: React.ReactNode }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, after: () => void) {
    setBusy(true);
    setErr(null);
    try {
      await action();
      after();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy text-white">
        <div className="mx-auto flex min-h-14 max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-2">
          <ProductLockup tone="dark" endorsement={t("brand.productOf")} />
          <LanguageSwitcher variant="dark" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:py-16">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{t("legal.gateTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("legal.gateBody", { version })}</p>
        <form
          className="card mt-6 space-y-5 p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api("/api/legal/accept", "POST", { accept: true, version }), () => router.refresh());
          }}
        >
          <LegalConsentCheckbox text={forAgency ? "auth.acceptTerms" : "legal.gateUser"} />
          <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-300">{err}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={busy}>{busy ? t("auth.wait") : t("legal.gateAccept")}</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => api("/api/auth/logout", "POST", {}), () => window.location.assign("/login"))}>{t("nav.signOut")}</button>
          </div>
        </form>
        <p className="mt-5 text-sm text-muted">{t("legal.gateDecline", { email })}</p>
      </main>
      {children}
    </div>
  );
}
