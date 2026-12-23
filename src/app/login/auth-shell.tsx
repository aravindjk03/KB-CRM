import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

export async function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-orange-600 via-orange-700 to-orange-900 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/15 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-amber-300/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.06)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]" aria-hidden />
        <Link href="/" className="relative flex items-center gap-3 text-lg font-semibold">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-orange-700 shadow-lg">P</span>PropPulse
        </Link>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">{t("auth.sidePitch")}</h2>
          <ul className="mt-8 space-y-4 text-white/90">
            {(["auth.sideP1", "auth.sideP2", "auth.sideP3"] as const).map((k) => (
              <li key={k} className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" />{t(k)}</li>
            ))}
          </ul>
          <p className="mt-10 flex items-center gap-2 text-xs text-white/75"><ShieldCheck className="h-4 w-4" />AES-256 encryption · rate-limited login · audit trail</p>
        </div>
      </aside>
      <main className="flex flex-col bg-card p-5 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold lg:invisible"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-brand text-white">P</span>PropPulse</Link>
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
