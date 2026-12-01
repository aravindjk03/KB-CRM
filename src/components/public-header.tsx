import Link from "next/link";
import { LanguageSwitcher } from "@/i18n/client";

export function PublicHeader({ org, nav }: { org: { name: string; slug: string; logoUrl: string | null }; nav?: React.ReactNode }) {
  return (
    <header className="border-b border-white/10 bg-navy text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <Link href={`/p/${org.slug}`} className="flex items-center gap-3">
          {org.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logoUrl} alt="" className="h-9 w-9 rounded-md bg-white object-contain p-0.5" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-[var(--brand)] to-blue-900 text-sm font-bold ring-1 ring-white/20">{org.name.slice(0, 2).toUpperCase()}</span>
          )}
          <span className="text-base font-semibold tracking-tight">{org.name}</span>
        </Link>
        <div className="flex items-center gap-3">
          {nav}
          <LanguageSwitcher variant="dark" />
        </div>
      </div>
    </header>
  );
}
