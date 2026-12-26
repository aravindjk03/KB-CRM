import Link from "next/link";
import { COMPANY, LEGAL_LINKS } from "@/lib/company";
import { getT } from "@/i18n/server";
import { CompanyLink } from "./brand";

/** One-line footer for the app, sign-in, agency and customer pages: owner, copyright, legal links. */
export async function SiteFooter({ className = "" }: { className?: string }) {
  const { t } = await getT();
  return (
    <footer className={`border-t border-border bg-card text-xs text-muted ${className}`}>
      <div className="mx-auto flex max-w-[88rem] flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CompanyLink label={t("brand.productOf")} />
          <span>© {new Date().getFullYear()} {COMPANY.legalName ?? COMPANY.name}</span>
        </div>
        <nav aria-label={t("legal.title")} className="flex flex-wrap gap-x-4 gap-y-2">
          {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className="py-0.5 underline-offset-4 hover:text-foreground hover:underline">{t(l.key)}</Link>)}
        </nav>
      </div>
    </footer>
  );
}
