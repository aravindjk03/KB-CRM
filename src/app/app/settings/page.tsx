import Link from "next/link";
import { requireUser, isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Card, Badge } from "@/components/ui";
import { appUrl, getSettings, secretStatus } from "@/lib/settings";
import { PLANS, billingEnabled, planLimits, usage } from "@/lib/billing";
import { CopyField } from "@/components/client";
import { General, Integrations, Team, ApiKeys, Webhooks, Billing, MyProfile } from "./settings-client";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n";
import { SsoSettings, RetentionSettings, KeyRotation, BusinessRules, FailedJobs } from "./security-client";
import { getSso, platformProviders } from "@/lib/sso";
import { keyStatus } from "@/lib/keys";
import { Card as UiCard, Badge as UiBadge } from "@/components/ui";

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
  const { tab = "general", status } = await searchParams;
  const admin = isAdmin(user);
  if (!admin) {
    return (
      <>
        <PageHeader title={t("settings.title")} />
        <MyProfile user={{ id: user.id, name: user.name, phone: user.phone, areas: user.areas, languages: user.languages }} />
      </>
    );
  }
  const s = getSettings(org);
  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="no-scrollbar -mx-4 -mt-2 mb-6 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="inline-flex gap-1 rounded-xl border border-border bg-card p-1 shadow-[var(--shadow-sm)]" role="tablist">
          {TABS.map((tb) => (
            <Link key={tb.id} role="tab" aria-selected={tab === tb.id} href={`?tab=${tb.id}`} className={`shrink-0 rounded-lg px-3.5 py-2 text-sm transition-colors ${tab === tb.id ? "bg-brand-soft font-semibold text-brand-strong dark:text-brand" : "text-muted hover:bg-background hover:text-foreground"}`}>{t(tb.label)}</Link>
          ))}
        </div>
      </div>
      {tab === "general" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <General org={{ name: org.name, currency: org.currency, timezone: org.timezone, brandColor: org.brandColor, logoUrl: org.logoUrl }} />
          <MyProfile user={{ id: user.id, name: user.name, phone: user.phone, areas: user.areas, languages: user.languages }} />
        </div>
      )}
      {tab === "integrations" && secretStatus(org).unreadable && (
        <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {t("settings.secretsUnreadable")}
        </div>
      )}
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
      {tab === "developers" && <DevelopersTab orgId={org.id} slug={org.slug} />}
      {tab === "billing" && <BillingTab org={org} status={status} />}
      {tab === "security" && <SecurityTab org={org} userId={user.id} />}
    </>
  );
}

async function TeamTab({ orgId, meId }: { orgId: string; meId: string }) {
  const users = await db.user.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "asc" } });
  return <Team meId={meId} users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, active: u.active, areas: u.areas, languages: u.languages }))} />;
}

async function DevelopersTab({ orgId, slug }: { orgId: string; slug: string }) {
  const [keys, hooks] = await Promise.all([
    db.apiKey.findMany({ where: { organizationId: orgId, revokedAt: null }, orderBy: { createdAt: "desc" } }),
    db.webhookEndpoint.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="1. Website widget (no code)">
        <p className="mb-3 text-sm text-muted">Paste before <code>&lt;/body&gt;</code> on your website, WordPress, Wix or landing pages. Every enquiry becomes a lead and gets the instant WhatsApp + AI call.</p>
        <CopyField value={`<script src="${appUrl("/widget.js")}" data-agency="${slug}" data-color="#4f46e5" async></script>`} />
        <p className="mt-3 text-xs text-muted">Inline instead of floating: add <code>data-inline=&quot;#my-div&quot;</code>. For one listing: <code>data-property=&quot;PROPERTY_ID&quot;</code>.</p>
      </Card>
      <Card title="2. Hosted pages">
        <div className="space-y-3">
          <CopyField label="Lead form (share link, QR code or iframe)" value={appUrl(`/f/${slug}`)} />
          <CopyField label="Public listings page" value={appUrl(`/p/${slug}`)} />
          <CopyField label="iframe embed" value={`<iframe src="${appUrl(`/f/${slug}?embed=1`)}" style="width:100%;height:620px;border:0"></iframe>`} />
        </div>
      </Card>
      <Card title="3. REST API">
        <p className="mb-3 text-sm text-muted">Connect your own website, app, ERP or portals. Full reference: <Link className="text-brand underline underline-offset-2" href="/docs" target="_blank">API docs ↗</Link></p>
        <ApiKeys keys={keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, lastUsedAt: k.lastUsedAt?.toISOString() ?? null }))} />
      </Card>
      <Card title="4. Outgoing webhooks">
        <p className="mb-3 text-sm text-muted">We POST JSON signed with HMAC-SHA256 (<code>X-PropPulse-Signature</code>) on: lead.created, lead.updated, lead.stage_changed, call.completed, visit.scheduled, visit.completed, message.received.</p>
        <Webhooks hooks={hooks.map((h) => ({ id: h.id, url: h.url, events: h.events, secret: h.secret }))} />
      </Card>
    </div>
  );
}

async function BillingTab({ org, status }: { org: Awaited<ReturnType<typeof requireUser>>["organization"]; status?: string }) {
  const u = await usage(org.id);
  const limits = planLimits(org);
  const fmt = (n: number) => (n === Infinity ? "∞" : n.toLocaleString());
  return (
    <div className="space-y-6">
      {status === "success" && <div className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900">Thanks! Your subscription is being activated.</div>}
      <Card title="Current plan">
        <p className="text-sm">
          <Badge tone="purple">{org.plan.replace("_", " ")}</Badge> {org.subscriptionStatus && <Badge>{org.subscriptionStatus}</Badge>}
          {org.plan === "TRIAL" && org.trialEndsAt && <span className="ml-2 text-muted">Trial ends {org.trialEndsAt.toDateString()}</span>}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 text-sm">
          <div>Users: <b>{u.users}</b> / {fmt(limits.users)}</div>
          <div>Leads this month: <b>{u.leads}</b> / {fmt(limits.leadsPerMonth)}</div>
          <div>AI calls this month: <b>{u.aiCalls}</b> / {fmt(limits.aiCallsPerMonth)}</div>
        </div>
        {!billingEnabled() && <p className="mt-3 text-xs text-muted">Self-hosted mode: billing is disabled and all features are unlocked. Set BILLING_ENABLED=true to run this as a paid SaaS.</p>}
      </Card>
      {billingEnabled() && <Billing plans={PLANS.map((p) => ({ id: p.id, name: p.name, price: p.priceMonthly[org.currency === "INR" ? "INR" : "USD"], currency: org.currency === "INR" ? "INR" : "USD", features: p.features, users: p.users, leads: p.leadsPerMonth, aiCalls: p.aiCallsPerMonth }))} current={org.plan} hasCustomer={Boolean(org.stripeCustomerId)} />}
    </div>
  );
}

async function SecurityTab({ org, userId }: { org: Awaited<ReturnType<typeof requireUser>>["organization"]; userId: string }) {
  const [keys, logs, requests, logins, failedJobs] = await Promise.all([
    keyStatus(org.id),
    db.auditLog.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.dataRequest.findMany({ where: { organizationId: org.id, status: { not: "pending" } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.loginEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.job.findMany({ where: { organizationId: org.id, status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 25, select: { id: true, type: true, attempts: true, lastError: true, updatedAt: true, payload: true } }),
  ]);
  const s = getSettings(org);
  return (
    <div className="space-y-6">
      <SsoSettings initial={getSso(org)} platform={platformProviders()} callbackUrl={appUrl("/api/auth/sso/callback")} oidcSecretSet={secretStatus(org).oidcClientSecret} />
      <div className="grid gap-6 lg:grid-cols-2">
        <RetentionSettings initial={s.retention} />
        <KeyRotation current={keys.current} stored={keys.stored} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <BusinessRules agentPct={s.commissions.agentPct} countryCode={s.channels.countryCode ?? ""} />
        <FailedJobs jobs={failedJobs.map((j) => ({ id: j.id, type: j.type, attempts: j.attempts, lastError: j.lastError?.slice(0, 300) ?? null, updatedAt: j.updatedAt.toISOString(), leadId: (j.payload as { leadId?: string } | null)?.leadId ?? null }))} />
      </div>
      <UiCard title="Your recent sign-ins (alerts are emailed for new devices)">
        <ul className="divide-y divide-border text-sm">
          {logins.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>{l.createdAt.toLocaleString("en-IN", { timeZone: org.timezone })} · {l.method} · {l.ip ?? "?"}{l.city ? ` · ${l.city}, ${l.country}` : ""}</span>
              {l.newDevice && <UiBadge tone="amber">new device</UiBadge>}
            </li>
          ))}
        </ul>
      </UiCard>
      <div className="grid gap-6 lg:grid-cols-2">
        <UiCard title="Data-subject requests (DPDP / GDPR)">
          {requests.length === 0 ? <p className="text-sm text-muted">None yet. Customers can use your public page: <a className="text-brand underline underline-offset-2" href={`/privacy/${org.slug}`} target="_blank">/privacy/{org.slug}</a></p> : (
            <ul className="divide-y divide-border text-sm">
              {requests.map((r) => <li key={r.id} className="py-2">{r.createdAt.toLocaleDateString()} · {r.type} · {r.channel.replace("_", "-")} · <UiBadge tone={r.status === "completed" ? "green" : r.status === "on_hold" ? "amber" : "gray"}>{r.status}</UiBadge>{r.scheduledFor && <span className="text-xs text-muted"> until {r.scheduledFor.toLocaleDateString()}</span>}</li>)}
            </ul>
          )}
        </UiCard>
        <UiCard title="Audit trail (last 60 events)">
          <ul className="max-h-96 divide-y divide-border overflow-y-auto text-xs">
            {logs.map((l) => <li key={l.id} className="py-1.5"><span className="text-muted">{l.createdAt.toLocaleString("en-IN", { timeZone: org.timezone })}</span> · <b>{l.action}</b> · {l.actorLabel ?? l.actorType}{l.ip ? ` · ${l.ip}` : ""}</li>)}
          </ul>
        </UiCard>
      </div>
    </div>
  );
}
