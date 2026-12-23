import Link from "next/link";
import { requireUser, isManager, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscriptionActive, billingEnabled } from "@/lib/billing";
import { daysUntil } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { Sidebar, MobileNav, BottomNav, UserMenu, Notifications, type NavGroup } from "./shell";
import { brandStyle } from "@/lib/brand";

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
    <Link href="/app" className="flex min-w-0 items-center gap-3">
      {org.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5" />
      ) : (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-brand text-sm font-bold text-white shadow-[0_2px_8px_-2px_rgb(234_88_12/0.5)]">
          {org.name.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">{org.name}</div>
        <div className="text-[11px] tracking-wide text-muted">PropPulse CRM</div>
      </div>
    </Link>
  );
  const quick = [groups[0].items[0], groups[0].items[1], groups[0].items[2], groups[0].items.find((i) => i.icon === "visits")!].filter(Boolean);
  return (
    <div className="flex min-h-screen" style={brandStyle(org.brandColor)}>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 border-r border-border bg-card px-3 py-5 lg:flex">
        <div className="px-2">{brand}</div>
        <Sidebar groups={groups} />
        <UserMenu name={user.name} role={user.role} signOut={t("nav.signOut")} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-border px-4 sm:h-14 md:px-8">
          {/* the blur sits on its own layer: on the header itself it would trap the fixed drawer inside */}
          <div className="absolute inset-0 -z-10 bg-card/85 backdrop-blur-md" aria-hidden />
          <div className="flex min-w-0 items-center gap-3 lg:hidden">
            <MobileNav groups={groups} brand={brand} footer={<UserMenu name={user.name} role={user.role} signOut={t("nav.signOut")} />} />
            <span className="truncate text-sm font-semibold">{org.name}</span>
          </div>
          <div className="hidden text-sm lg:block">
            {billingEnabled() && !subscriptionActive(org) ? (
              <Link href="/app/settings?tab=billing" className="font-medium text-red-700 dark:text-red-300">{t("nav.subscriptionInactive")} →</Link>
            ) : trialDays !== null ? (
              <Link href="/app/settings?tab=billing" className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand-strong ring-1 ring-brand-tint dark:text-brand">
                {t("nav.trialLeft", { n: trialDays })} · <span className="underline underline-offset-2">{t("nav.upgrade")}</span>
              </Link>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            {isAdmin(user) && (
              <Link href={`/p/${org.slug}`} target="_blank" className="btn-ghost hidden text-xs xl:inline-flex">{t("nav.publicListings")} ↗</Link>
            )}
            <Notifications initialUnread={unread} />
          </div>
        </header>
        <main className="animate-in mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 md:px-8 md:py-8">{children}</main>
      </div>
      <BottomNav items={quick} moreLabel={t("nav.more")} groups={groups} brand={brand} />
    </div>
  );
}
