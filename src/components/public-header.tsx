import Link from "next/link";
import { LanguageSwitcher } from "@/i18n/client";

export function PublicHeader({ org, nav }: { org: { name: string; slug: string; logoUrl: string | null }; nav?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <Link href={`/p/${org.slug}`} className="flex min-w-0 items-center gap-3">
          {org.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logoUrl} alt="" className="h-9 w-9 rounded-lg border border-border bg-white object-contain p-0.5" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-brand text-sm font-bold text-white shadow-sm">{org.name.slice(0, 2).toUpperCase()}</span>
          )}
          <span className="truncate text-base font-semibold tracking-tight">{org.name}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {nav}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
