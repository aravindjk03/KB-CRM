import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

export async function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[var(--brand)]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl" />
        <Link href="/" className="relative flex items-center gap-3 text-lg font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--brand)] ring-1 ring-white/20">P</span>PropPulse
        </Link>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">{t("auth.sidePitch")}</h2>
          <ul className="mt-8 space-y-4 text-white/80">
            {(["auth.sideP1", "auth.sideP2", "auth.sideP3"] as const).map((k) => (
              <li key={k} className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gold" />{t(k)}</li>
            ))}
          </ul>
          <p className="mt-10 flex items-center gap-2 text-xs text-white/50"><ShieldCheck className="h-4 w-4" />AES-256 encryption · rate-limited login · audit trail</p>
        </div>
      </aside>
      <main className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-semibold text-brand lg:invisible">PropPulse</Link>
          <LanguageSwitcher />
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
