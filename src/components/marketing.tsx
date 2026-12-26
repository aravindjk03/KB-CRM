import Link from "next/link";
import { COMPANY, LEGAL_LINKS } from "@/lib/company";
import { billingEnabled } from "@/lib/billing";
import { currentUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { CompanyLink, ProductLockup } from "./brand";
import { MarketingMenu } from "./marketing-menu";

const WIDE = "mx-auto w-full max-w-[80rem] px-4 md:px-8";

/** Top bar of the product site: landing, developer docs and security pages. */
export async function MarketingHeader() {
  const { t } = await getT();
  const user = await currentUser();
  const nav = [
    ["/#product", t("land.navProduct")],
    ["/#how", t("land.navHow")],
    ["/#deployment", t("land.navDeploy")],
    ["/security", t("land.security")],
    ...(billingEnabled() ? [["/#pricing", t("land.pricing")]] : []),
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-navy text-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:text-[#0b0d10]">{t("nav.skip")}</a>
      <div className={`${WIDE} flex min-h-16 items-center gap-6 py-2.5`}>
        <Link href="/" className="shrink-0"><ProductLockup tone="dark" endorsement={t("brand.productOf")} /></Link>
        <nav aria-label={t("nav.main")} className="ml-2 hidden flex-1 items-center gap-x-6 whitespace-nowrap text-sm xl:flex">
          {nav.map(([href, label]) => <Link key={href} href={href} className="py-1 text-white/75 hover:text-white">{label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:block"><LanguageSwitcher variant="dark" /></span>
          {user ? (
            <Link href="/app" className="btn-primary">{t("land.openCrm")}</Link>
          ) : (
            <>
              <Link href="/login" className="btn hidden text-white/85 hover:text-white md:inline-flex">{t("auth.signIn")}</Link>
              <Link href="/signup" className="btn-primary hidden md:inline-flex">{t("auth.startFree")}</Link>
            </>
          )}
          <MarketingMenu label={t("nav.menu")}>
            {nav.map(([href, label]) => <Link key={href} href={href} className="block rounded-md px-3 py-2.5 text-white/85 hover:bg-white/10">{label}</Link>)}
            {!user && (
              <div className="mt-2 grid gap-2 border-t border-white/10 p-1 pt-3 md:hidden">
                <Link href="/signup" className="btn-primary">{t("auth.startFree")}</Link>
                <Link href="/login" className="btn border border-white/25 text-white">{t("auth.signIn")}</Link>
              </div>
            )}
            <div className="mt-2 border-t border-white/10 p-1 pt-3 sm:hidden"><LanguageSwitcher variant="dark" /></div>
          </MarketingMenu>
        </div>
      </div>
    </header>
  );
}

export async function MarketingFooter() {
  const { t } = await getT();
  const groups: { title: string; links: [string, string][] }[] = [
    {
      title: t("land.navProduct"),
      links: [
        ["/#product", t("land.features")],
        ["/#how", t("land.navHow")],
        ["/#deployment", t("land.navDeploy")],
        ...(billingEnabled() ? [["/#pricing", t("land.pricing")] as [string, string]] : []),
        ["/security", t("land.security")],
        ["/docs", t("land.navDocs")],
        ["/login", t("auth.signIn")],
      ],
    },
    {
      title: t("land.navCompany"),
      links: [
        [COMPANY.url, t("foot.about")],
        [COMPANY.linkedin, "LinkedIn"],
        [`mailto:${COMPANY.email}`, COMPANY.email],
      ],
    },
    { title: t("legal.title"), links: [...LEGAL_LINKS.map((l) => [l.href, t(l.key)] as [string, string]), ["/legal", t("foot.legalHome")]] },
  ];
  return (
    <footer className="border-t border-white/10 bg-navy text-sm text-white">
      <div className={`${WIDE} grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]`}>
        <div className="max-w-xs">
          <ProductLockup tone="dark" endorsement={t("brand.productOf")} />
          <p className="mt-5 leading-relaxed text-white/70">{t("foot.owner")}</p>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="font-sans text-sm font-medium text-white/60">{g.title}</h2>
            <ul className="mt-3 space-y-1">
              {g.links.map(([href, label]) => (
                <li key={href}>
                  {href.startsWith("/") ? (
                    <Link href={href} className="inline-block py-1 text-white/85 underline-offset-4 hover:underline">{label}</Link>
                  ) : (
                    <a href={href} rel="noopener" target={href.startsWith("http") ? "_blank" : undefined} className="inline-block max-w-full py-1 break-words text-white/85 underline-offset-4 hover:underline">{label}</a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/10 text-xs text-white/65">
        <div className={`${WIDE} flex flex-wrap items-center justify-between gap-4 py-5`}>
          <span>© {new Date().getFullYear()} {COMPANY.legalName}, {COMPANY.city}</span>
          <CompanyLink tone="dark" label={t("brand.productOf")} />
        </div>
      </div>
    </footer>
  );
}
