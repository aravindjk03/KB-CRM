import Link from "next/link";
import { requireUser, isManager, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscriptionActive, billingEnabled } from "@/lib/billing";
import { daysUntil } from "@/lib/format";
import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/i18n/client";
import { TopNav, MobileNav, BottomNav, UserMenu, Notifications, QuickSearch, type NavEntry, type NavItem } from "./shell";
import { brandStyle } from "@/lib/brand";
import { ProductMark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { OnboardingProvider } from "@/components/onboarding/provider";
import { savedProgress } from "@/lib/onboarding";
import { acceptedDocuments, needsAcceptance } from "@/lib/legal";
import { COMPANY, LEGAL_VERSION } from "@/lib/company";
import { AcceptanceGate } from "../legal/acceptance-gate";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { t } = await getT();
  const org = user.organization;
  if (needsAcceptance(user))
    return <AcceptanceGate version={LEGAL_VERSION} forAgency={acceptedDocuments(user).includes("dpa")} email={COMPANY.grievanceEmail}><SiteFooter /></AcceptanceGate>;
  const unread = await db.notification.count({ where: { organizationId: org.id, userId: user.id, read: false } });

  const dashboard: NavItem = { href: "/app", label: t("nav.dashboard"), icon: "dashboard" };
  const leads: NavItem = { href: "/app/leads", label: t("nav.leads"), icon: "leads" };
  const pipeline: NavItem = { href: "/app/pipeline", label: t("nav.pipeline"), icon: "pipeline" };
  const inbox: NavItem = { href: "/app/inbox", label: t("nav.inbox"), icon: "inbox" };
  const visits: NavItem = { href: "/app/visits", label: t("nav.visits"), icon: "visits" };
  const entries: NavEntry[] = [
    dashboard,
    leads,
    pipeline,
    { href: "/app/properties", label: t("nav.properties"), icon: "properties" },
    {
      label: t("nav.engage"),
      items: [
        inbox,
        { href: "/app/calls", label: t("nav.calls"), icon: "calls" },
        visits,
        { href: "/app/tasks", label: t("nav.tasks"), icon: "tasks" },
      ],
    },
    { href: "/app/deals", label: t("nav.deals"), icon: "deals" },
    ...(isManager(user)
      ? [
          {
            label: t("nav.growth"),
            items: [
              { href: "/app/insights", label: t("nav.insights"), icon: "insights" },
              { href: "/app/automations", label: t("nav.automations"), icon: "automations" },
              { href: "/app/partners", label: t("nav.partners"), icon: "partners" },
            ],
          } as NavEntry,
        ]
      : []),
    { href: "/app/settings", label: t("nav.settings"), icon: "settings" },
  ];

  const trialDays = org.plan === "TRIAL" && org.trialEndsAt ? daysUntil(org.trialEndsAt) : null;
  const inactive = billingEnabled() && !subscriptionActive(org);

  return (
    <div className="flex min-h-screen flex-col" style={brandStyle(org.brandColor)}>
      <OnboardingProvider initial={savedProgress(user)} name={user.name.split(" ")[0]}>
      <a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("nav.skip")}</a>
      <header className="sticky top-0 z-40">
        <div className="bg-navy text-white">
          <div className="mx-auto flex h-14 max-w-[88rem] items-center gap-3 px-4 md:px-6">
            <Link href="/app" className="flex min-w-0 items-center gap-2.5">
              {org.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logoUrl} alt="" className="h-8 w-8 shrink-0 rounded-md bg-white object-contain p-0.5" />
              ) : (
                <ProductMark className="h-8 w-8 shrink-0" />
              )}
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-display text-sm font-semibold">{org.name}</span>
                <span className="block truncate text-[11px] text-white/65">{t("brand.lockup")}</span>
              </span>
            </Link>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <QuickSearch />
              {inactive ? (
                <Link href="/app/settings?tab=billing" className="hidden rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white xl:block">{t("nav.subscriptionInactive")}</Link>
              ) : trialDays !== null ? (
                <Link href="/app/settings?tab=billing" className="hidden rounded-md border border-white/20 px-3 py-1.5 text-xs text-white/85 hover:border-white/40 hover:text-white xl:block">{t("nav.trialLeft", { n: trialDays })}</Link>
              ) : null}
              <div className="hidden sm:block"><LanguageSwitcher variant="dark" /></div>
              <Notifications initialUnread={unread} />
              <UserMenu name={user.name} email={user.email} role={user.role} publicHref={isAdmin(user) ? `/p/${org.slug}` : undefined} />
              <MobileNav entries={entries} />
            </div>
          </div>
        </div>
        <TopNav entries={entries} />
      </header>
      <main id="main" className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
      <SiteFooter className="pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" />
      <BottomNav items={[dashboard, leads, pipeline, inbox, visits]} />
      </OnboardingProvider>
    </div>
  );
}
