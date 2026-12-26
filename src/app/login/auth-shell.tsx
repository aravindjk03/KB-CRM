import Link from "next/link";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { ProductLockup } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";

export async function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <aside className="hidden bg-navy p-10 text-white lg:flex lg:flex-col xl:p-14">
          <Link href="/" className="self-start"><ProductLockup tone="dark" endorsement={t("brand.productOf")} /></Link>
          <div className="mt-auto max-w-md pt-16">
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance">{t("auth.sidePitch")}</h2>
            <ul className="mt-8 text-sm text-white/75">
              {(["auth.sideP1", "auth.sideP2", "auth.sideP3"] as const).map((k) => <li key={k} className="border-t border-white/15 py-3.5">{t(k)}</li>)}
            </ul>
          </div>
        </aside>
        <main className="flex flex-col bg-card px-4 py-5 sm:px-10">
          <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
            <Link href="/" className="lg:hidden"><ProductLockup endorsement={t("brand.productOf")} /></Link>
            <LanguageSwitcher />
          </div>
          <div className="mx-auto my-auto w-full max-w-sm py-10">
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
