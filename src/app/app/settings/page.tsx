import Link from "next/link";
import { requireUser, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, Figures, LINK, PageHeader, SectionNav } from "@/components/ui";
import { date, dateTime, label } from "@/components/labels";
import { appUrl, getSettings, secretStatus } from "@/lib/settings";
import { PLANS, billingEnabled, planLimits, usage } from "@/lib/billing";
import { CopyField } from "@/components/client";
import { General, Integrations, Team, ApiKeys, Webhooks, Billing, MyProfile } from "./settings-client";
import { getT } from "@/i18n/server";
import { LOCALE, type Key } from "@/i18n";
import { SsoSettings, RetentionSettings, KeyRotation, BusinessRules, FailedJobs } from "./security-client";
import { getSso, platformProviders } from "@/lib/sso";
import { keyStatus } from "@/lib/keys";

export const metadata = { title: "Settings" };

const TABS: { id: string; label: Key }[] = [
  { id: "general", label: "settings.general" },
  { id: "integrations", label: "settings.integrations" },
  { id: "team", label: "settings.team" },
  { id: "developers", label: "settings.developers" },
  { id: "security", label: "settings.security" },
  { id: "billing", label: "settings.billing" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const user = await requireUser();
  const { t } = await getT();
  const org = user.organization;
  const { tab: asked, status } = await searchParams;
  const tab = TABS.find((x) => x.id === asked)?.id ?? "general";
  const admin = isAdmin(user);
  if (!admin) {
    return (
      <>
        <PageHeader title={t("settings.title")} />
        <div className="max-w-2xl"><MyProfile user={{ id: user.id, name: user.name, phone: user.phone, areas: user.areas, languages: user.languages }} /></div>
      </>
    );
  }
  const s = getSettings(org);
  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <div data-tour="settings-tabs" className="min-w-0"><SectionNav label={t("settings.title")} current={tab} items={TABS.map((x) => ({ id: x.id, label: t(x.label) }))} /></div>
        <div className={`min-w-0 space-y-4 ${tab === "team" || tab === "billing" ? "" : "max-w-3xl"}`}>
          {tab === "general" && (
            <>
              <General org={{ name: org.name, currency: org.currency, timezone: org.timezone, brandColor: org.brandColor, logoUrl: org.logoUrl }} />
              <MyProfile user={{ id: user.id, name: user.name, phone: user.phone, areas: user.areas, languages: user.languages }} />
            </>
          )}
          {tab === "integrations" && secretStatus(org).unreadable && <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300">{t("settings.secretsUnreadable")}</div>}
          {tab === "integrations" && (
            <Integrations
              status={secretStatus(org)}
              channels={s.channels}
              urls={{
                voiceInbound: appUrl("/api/webhooks/twilio/voice/inbound"),
                messaging: appUrl("/api/webhooks/twilio/message"),
                facebook: appUrl(`/api/webhooks/facebook?org=${org.slug}`),
              }}
            />
          )}
          {tab === "team" && <TeamTab orgId={org.id} meId={user.id} />}
          {tab === "developers" && <DevelopersTab org={org} />}
          {tab === "billing" && <BillingTab org={org} status={status} />}
          {tab === "security" && <SecurityTab org={org} userId={user.id} />}
        </div>
      </div>
    </>
  );
}

type Org = Awaited<ReturnType<typeof requireUser>>["organization"];

async function TeamTab({ orgId, meId }: { orgId: string; meId: string }) {
  const users = await db.user.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "asc" } });
  return <Team meId={meId} users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, active: u.active, areas: u.areas, languages: u.languages }))} />;
}

async function DevelopersTab({ org }: { org: Org }) {
  const { t, lang } = await getT();
  const [keys, hooks] = await Promise.all([
    db.apiKey.findMany({ where: { organizationId: org.id, revokedAt: null }, orderBy: { createdAt: "desc" } }),
    db.webhookEndpoint.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <Card title={t("dev.pages")}>
        <p className="mb-3 text-sm text-muted">{t("dev.pagesHint")}</p>
        <div className="space-y-3">
          <CopyField label={t("dev.form")} value={appUrl(`/f/${org.slug}`)} />
          <CopyField label={t("dev.listings")} value={appUrl(`/p/${org.slug}`)} />
          <CopyField label={t("dev.iframe")} value={`<iframe src="${appUrl(`/f/${org.slug}?embed=1`)}" style="width:100%;height:620px;border:0"></iframe>`} />
        </div>
      </Card>
      <Card title={t("dev.widget")}>
        <p className="mb-3 text-sm text-muted">{t("dev.widgetHint")}</p>
        <CopyField label={t("dev.widgetCode")} value={`<script src="${appUrl("/widget.js")}" data-agency="${org.slug}" data-color="${org.brandColor}" async></script>`} />
        <p className="mt-3 text-xs text-muted">{t("dev.widgetInline")} <code>data-inline=&quot;#my-div&quot;</code>. {t("dev.widgetProperty")} <code>data-property=&quot;PROPERTY_ID&quot;</code>.</p>
      </Card>
      <Card title={t("dev.api")}>
        <p className="mb-3 text-sm text-muted">{t("dev.apiHint")} <Link className={LINK} href="/docs" target="_blank">{t("dev.apiDocs")}</Link></p>
        <ApiKeys keys={keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, lastUsed: k.lastUsedAt ? date(k.lastUsedAt, LOCALE[lang], org.timezone) : null }))} />
      </Card>
      <Card title={t("dev.webhooks")}>
        <p className="mb-3 text-sm text-muted">{t("dev.webhooksHint")} <Link className={LINK} href="/docs" target="_blank">{t("dev.apiDocs")}</Link></p>
        <Webhooks hooks={hooks.map((h) => ({ id: h.id, url: h.url, events: h.events, secret: h.secret }))} />
      </Card>
    </>
  );
}

async function BillingTab({ org, status }: { org: Org; status?: string }) {
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const u = await usage(org.id);
  const limits = planLimits(org);
  const of = (n: number) => (n === Infinity ? t("billing.noLimit") : t("billing.of", { n: n.toLocaleString("en-IN") }));
  return (
    <>
      {status === "success" && <div role="status" className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">{t("billing.activating")}</div>}
      <Card flush title={t("billing.current")}>
        <p className="flex flex-wrap items-center gap-2 px-4 pt-4 text-sm">
          <span className="font-semibold">{label(t, "plan", org.plan)}</span>
          {org.subscriptionStatus && <Badge tone={org.subscriptionStatus === "active" ? "green" : "amber"}>{label(t, "subStatus", org.subscriptionStatus)}</Badge>}
          {org.plan === "TRIAL" && org.trialEndsAt && <span className="text-muted">{t("billing.trialEnds", { date: date(org.trialEndsAt, loc, org.timezone) })}</span>}
        </p>
        <Figures
          className="m-4 lg:grid-cols-3!"
          items={[
            { label: t("billing.users"), value: u.users, hint: of(limits.users) },
            { label: t("billing.leads"), value: u.leads.toLocaleString("en-IN"), hint: of(limits.leadsPerMonth) },
            { label: t("billing.aiCalls"), value: u.aiCalls.toLocaleString("en-IN"), hint: of(limits.aiCallsPerMonth) },
          ]}
        />
        {!billingEnabled() && <p className="border-t border-border px-4 py-3 text-xs text-muted">{t("billing.selfHosted")}</p>}
      </Card>
      {billingEnabled() && <Billing plans={PLANS.map((p) => ({ id: p.id, name: p.name, price: p.priceMonthly[org.currency === "INR" ? "INR" : "USD"], currency: org.currency === "INR" ? "INR" : "USD", features: p.features, users: p.users, leads: p.leadsPerMonth, aiCalls: p.aiCallsPerMonth }))} current={org.plan} hasCustomer={Boolean(org.stripeCustomerId)} />}
    </>
  );
}

async function SecurityTab({ org, userId }: { org: Org; userId: string }) {
  const { t, lang } = await getT();
  const loc = LOCALE[lang];
  const at = (d: Date) => dateTime(d, loc, org.timezone);
  const [keys, logs, requests, logins, failedJobs] = await Promise.all([
    keyStatus(org.id),
    db.auditLog.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.dataRequest.findMany({ where: { organizationId: org.id, status: { not: "pending" } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.loginEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.job.findMany({ where: { organizationId: org.id, status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 25, select: { id: true, type: true, attempts: true, lastError: true, updatedAt: true, payload: true } }),
  ]);
  const s = getSettings(org);
  return (
    <>
      <SsoSettings initial={getSso(org)} platform={platformProviders()} callbackUrl={appUrl("/api/auth/sso/callback")} oidcSecretSet={secretStatus(org).oidcClientSecret} />
      <BusinessRules agentPct={s.commissions.agentPct} countryCode={s.channels.countryCode ?? ""} />
      <RetentionSettings initial={s.retention} />
      <Card flush title={t("sec.requests")} count={requests.length}>
        {requests.length === 0 ? <p className="p-4 text-sm text-muted">{t("sec.noRequests")} <a className={LINK} href={`/privacy/${org.slug}`} target="_blank">{t("sec.privacyPage")}</a></p> : (
          <ul className="divide-y divide-border text-sm">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5">
                <span>{label(t, "reqType", r.type)} <span className="text-muted">({label(t, "reqChannel", r.channel)})</span><span className="block text-xs text-muted">{at(r.createdAt)}</span></span>
                <span className="flex items-center gap-2"><Badge tone={r.status === "completed" ? "green" : r.status === "on_hold" ? "amber" : "gray"}>{label(t, "reqStatus", r.status)}</Badge>{r.scheduledFor && <span className="text-xs text-muted">{t("sec.until", { date: date(r.scheduledFor, loc, org.timezone) })}</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card flush title={t("sec.signins")}>
        <p className="px-4 pt-3 text-xs text-muted">{t("sec.signinsHint")}</p>
        <ul className="divide-y divide-border text-sm">
          {logins.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <span>{at(l.createdAt)}<span className="block text-xs text-muted">{[label(t, "signin", l.method), l.city && `${l.city}, ${l.country}`, l.ip].filter(Boolean).join(" · ")}</span></span>
              {l.newDevice && <Badge tone="amber">{t("sec.newDevice")}</Badge>}
            </li>
          ))}
        </ul>
      </Card>
      <Card flush title={t("sec.audit")}>
        <ul className="max-h-96 divide-y divide-border overflow-y-auto text-sm" tabIndex={0} aria-label={t("sec.audit")}>
          {logs.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-x-3 px-4 py-2">
              <span className="min-w-0"><span className="font-medium">{label(t, "audit", l.action.replace(/\./g, "_"))}</span><span className="block text-xs text-muted wrap-anywhere">{l.actorLabel ?? label(t, "actor", l.actorType)}{l.ip ? ` · ${l.ip}` : ""}</span></span>
              <span className="text-xs text-muted">{at(l.createdAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <FailedJobs jobs={failedJobs.map((j) => ({ id: j.id, type: j.type, attempts: j.attempts, lastError: j.lastError?.slice(0, 300) ?? null, at: at(j.updatedAt), leadId: (j.payload as { leadId?: string } | null)?.leadId ?? null }))} />
      <KeyRotation current={keys.current} stored={keys.stored} />
    </>
  );
}
