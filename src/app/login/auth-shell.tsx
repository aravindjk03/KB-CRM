import Link from "next/link";
import { ProductMark } from "@/components/brand";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

export async function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <Link href="/" className="relative flex items-center gap-3 text-lg font-semibold">
          <ProductMark className="h-9 w-9" />{t("brand.lockup")}
        </Link>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">{t("auth.sidePitch")}</h2>
          <ul className="mt-8 space-y-4 text-white/90">
            {(["auth.sideP1", "auth.sideP2", "auth.sideP3"] as const).map((k) => (
              <li key={k} className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gold" />{t(k)}</li>
            ))}
          </ul>
          <p className="mt-10 flex items-center gap-2 text-xs text-white/75"><ShieldCheck className="h-4 w-4" />AES-256 encryption · rate-limited login · audit trail</p>
        </div>
      </aside>
      <main className="flex flex-col bg-card p-5 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold lg:invisible"><ProductMark className="h-9 w-9" />PropPulse</Link>
          <LanguageSwitcher />
        </div>
        <div className="animate-in mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
