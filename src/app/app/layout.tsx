import { daysUntil } from "@/lib/format";
import Link from "next/link";
import { requireUser, isManager, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscriptionActive, billingEnabled } from "@/lib/billing";
import { NavLinks, UserMenu, Notifications } from "./shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const org = user.organization;
  const unread = await db.notification.count({ where: { organizationId: org.id, userId: user.id, read: false } });
  const nav = [
    { href: "/app", label: "Dashboard", icon: "▦" },
    { href: "/app/leads", label: "Leads", icon: "👥" },
    { href: "/app/pipeline", label: "Pipeline", icon: "⇶" },
    { href: "/app/properties", label: "Properties", icon: "🏠" },
    { href: "/app/inbox", label: "Inbox", icon: "💬" },
    { href: "/app/calls", label: "Calls", icon: "📞" },
    { href: "/app/visits", label: "Site visits", icon: "📅" },
    { href: "/app/tasks", label: "Tasks", icon: "✓" },
    ...(isManager(user)
      ? [
          { href: "/app/insights", label: "AI insights", icon: "✨" },
          { href: "/app/automations", label: "Automations", icon: "⚡" },
          { href: "/app/partners", label: "Partners & owners", icon: "🤝" },
        ]
      : []),
    { href: "/app/settings", label: "Settings", icon: "⚙" },
  ];
  const trialDays = org.plan === "TRIAL" && org.trialEndsAt ? daysUntil(org.trialEndsAt) : null;
  return (
    <div className="flex min-h-screen" style={{ ["--brand" as string]: org.brandColor }}>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-card p-4 md:flex">
        <Link href="/app" className="mb-6 flex items-center gap-2 px-2">
          {org.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logoUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand font-bold text-white">{org.name[0]}</div>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{org.name}</div>
            <div className="text-[11px] text-muted">PropPulse CRM</div>
          </div>
        </Link>
        <NavLinks items={nav} />
        <div className="mt-auto">
          <UserMenu name={user.name} role={user.role} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur md:px-8">
          <div className="md:hidden">
            <NavLinks items={nav} mobile />
          </div>
          <div className="hidden text-sm text-muted md:block">
            {billingEnabled() && !subscriptionActive(org) ? (
              <Link href="/app/settings?tab=billing" className="font-medium text-red-600">Subscription inactive — choose a plan →</Link>
            ) : trialDays !== null ? (
              <Link href="/app/settings?tab=billing">Free trial: {trialDays} day{trialDays === 1 ? "" : "s"} left · <span className="text-brand">Upgrade</span></Link>
            ) : (
              <span>Welcome back, {user.name.split(" ")[0]}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isAdmin(user) && <Link href={`/p/${org.slug}`} target="_blank" className="btn-ghost hidden text-xs sm:inline-flex">Public listings ↗</Link>}
            <Notifications initialUnread={unread} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
