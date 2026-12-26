import Link from "next/link";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";

type Agency = { name: string; slug: string; logoUrl: string | null };

export function AgencyMark({ org }: { org: Agency }) {
  return org.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={org.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-md border border-border bg-white object-contain p-0.5" />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-foreground text-sm font-semibold text-background" aria-hidden>{org.name.slice(0, 2).toUpperCase()}</span>
  );
}

export function PublicHeader({ org, nav }: { org: Agency; nav?: React.ReactNode }) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 md:px-6">
        <Link href={`/p/${org.slug}`} className="flex min-w-0 items-center gap-3">
          <AgencyMark org={org} />
          <span className="truncate font-display text-lg font-semibold tracking-tight">{org.name}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {nav}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}

/** These pages belong to the agency, so the product line stays small. */
export async function PublicFooter({ org }: { org: Agency }) {
  const { t } = await getT();
  return (
    <footer className="mt-auto border-t border-border bg-card text-xs text-muted">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 md:px-6">
        <span>© {new Date().getFullYear()} {org.name}</span>
        <Link href={`/privacy/${org.slug}`} className="py-1 underline-offset-4 hover:text-foreground hover:underline">{t("pubPrivacy.link")}</Link>
        <Link href="/" className="py-1 underline-offset-4 hover:text-foreground hover:underline">{t("pub.powered")}</Link>
      </div>
    </footer>
  );
}
