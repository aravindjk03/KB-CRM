import Link from "next/link";
import { requireUser, isManager, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscriptionActive, billingEnabled } from "@/lib/billing";
import { daysUntil } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { Sidebar, MobileNav, UserMenu, Notifications, type NavGroup } from "./shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { t } = await getT();
  const org = user.organization;
  const unread = await db.notification.count({ where: { organizationId: org.id, userId: user.id, read: false } });
  const groups: NavGroup[] = [
    {
      label: t("nav.workspace"),
      items: [
        { href: "/app", label: t("nav.dashboard"), icon: "dashboard" },
        { href: "/app/leads", label: t("nav.leads"), icon: "leads" },
        { href: "/app/pipeline", label: t("nav.pipeline"), icon: "pipeline" },
        { href: "/app/properties", label: t("nav.properties"), icon: "properties" },
        { href: "/app/inbox", label: t("nav.inbox"), icon: "inbox" },
        { href: "/app/calls", label: t("nav.calls"), icon: "calls" },
        { href: "/app/visits", label: t("nav.visits"), icon: "visits" },
        { href: "/app/deals", label: t("nav.deals"), icon: "deals" },
        { href: "/app/tasks", label: t("nav.tasks"), icon: "tasks" },
      ],
    },
    ...(isManager(user)
      ? [
          {
            label: t("nav.growth"),
            items: [
              { href: "/app/insights", label: t("nav.insights"), icon: "insights" },
              { href: "/app/automations", label: t("nav.automations"), icon: "automations" },
              { href: "/app/partners", label: t("nav.partners"), icon: "partners" },
            ],
          } as NavGroup,
        ]
      : []),
    { label: t("nav.admin"), items: [{ href: "/app/settings", label: t("nav.settings"), icon: "settings" }] },
  ];
  const trialDays = org.plan === "TRIAL" && org.trialEndsAt ? daysUntil(org.trialEndsAt) : null;
  const brand = (
    <Link href="/app" className="flex items-center gap-3">
      {org.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logoUrl} alt="" className="h-9 w-9 rounded-md bg-white object-contain p-0.5" />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-brand to-blue-900 text-sm font-bold text-white ring-1 ring-white/20">
          {org.name.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-white">{org.name}</div>
        <div className="text-[11px] tracking-wide text-white/50">PropPulse CRM</div>
      </div>
    </Link>
  );
  return (
    <div className="flex min-h-screen" style={{ ["--brand" as string]: org.brandColor }}>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy px-3 py-5 lg:flex">
        <div className="mb-6 px-2">{brand}</div>
        <Sidebar groups={groups} />
        <div className="mt-auto space-y-3 px-1">
          <UserMenu name={user.name} role={user.role} signOut={t("nav.signOut")} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <MobileNav groups={groups} brand={brand} />
            <span className="truncate text-sm font-semibold">{org.name}</span>
          </div>
          <div className="hidden text-sm lg:block">
            {billingEnabled() && !subscriptionActive(org) ? (
              <Link href="/app/settings?tab=billing" className="font-medium text-red-600">{t("nav.subscriptionInactive")} →</Link>
            ) : trialDays !== null ? (
              <Link href="/app/settings?tab=billing" className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900">
                {t("nav.trialLeft", { n: trialDays })} · <span className="underline">{t("nav.upgrade")}</span>
              </Link>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            {isAdmin(user) && (
              <Link href={`/p/${org.slug}`} target="_blank" className="btn-ghost hidden text-xs xl:inline-flex">{t("nav.publicListings")} ↗</Link>
            )}
            <Notifications initialUnread={unread} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
