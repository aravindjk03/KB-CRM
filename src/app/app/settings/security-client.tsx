"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton, api, CopyField, useSaver } from "@/components/client";
import { Badge, LINK } from "@/components/ui";
import { label } from "@/components/labels";
import { useT } from "@/i18n/client";
import { SsoDomains } from "./sso-domains";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}</div>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

const ROLES = ["AGENT", "TELECALLER", "MANAGER", "ADMIN"];

type Sso = { enforce?: boolean; providers?: string[]; allowedDomains?: string[]; autoProvision?: boolean; defaultRole?: string; microsoftTenantId?: string; oidc?: { issuer?: string; clientId?: string; label?: string } };

export function SsoSettings({ initial, platform, callbackUrl, oidcSecretSet }: { initial: Sso; platform: string[]; callbackUrl: string; oidcSecretSet: boolean }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [s, setS] = useState<Sso>({ providers: [], allowedDomains: [], defaultRole: "AGENT", ...initial, oidc: { issuer: "", clientId: "", label: "", ...(initial.oidc ?? {}) } });
  const [domainText, setDomainText] = useState((initial.allowedDomains ?? []).join(", "));
  const [secret, setSecret] = useState("");
  const toggle = (p: string) => setS({ ...s, providers: s.providers?.includes(p) ? s.providers.filter((x) => x !== p) : [...(s.providers ?? []), p] });
  return (
    <Section title={t("sso.title")} hint={t("sso.titleHint")}>
      <fieldset>
        <legend className="label">{t("sso.providers")}</legend>
        <ul className="divide-y divide-border rounded-md border border-border">
          {[
            { id: "google", name: "Google Workspace", available: platform.includes("google") },
            { id: "microsoft", name: "Microsoft 365 (Entra ID)", available: platform.includes("microsoft") },
            { id: "oidc", name: t("sso.other"), available: true },
          ].map((p) => (
            <li key={p.id}>
              <label className="flex items-start gap-3 px-3 py-2.5 text-sm">
                <input type="checkbox" disabled={!p.available} checked={s.providers?.includes(p.id) ?? false} onChange={() => toggle(p.id)} className="mt-0.5" />
                <span className={p.available ? "" : "text-muted"}>{p.name}{!p.available && <span className="block text-xs text-muted">{t("sso.unavailable")}</span>}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">{t("sso.emailDomains")}</span><input className="input" value={domainText} onChange={(e) => { setDomainText(e.target.value); setS({ ...s, allowedDomains: e.target.value.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) }); }} placeholder="abcrealty.com" /></label>
        {s.providers?.includes("microsoft") && <label className="block"><span className="label">{t("sso.tenant")} *</span><input className="input" value={s.microsoftTenantId ?? ""} onChange={(e) => setS({ ...s, microsoftTenantId: e.target.value.trim() })} placeholder="00000000-0000-0000-0000-000000000000" /></label>}
      </div>
      <SsoDomains saved={initial.allowedDomains ?? []} />
      {s.providers?.includes("oidc") && (
        <div className="grid gap-3 rounded-md border border-border p-4 sm:grid-cols-2">
          <label className="block"><span className="label">{t("sso.issuer")}</span><input className="input" value={s.oidc?.issuer ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, issuer: e.target.value.trim() } })} placeholder="https://yourco.okta.com" /></label>
          <label className="block"><span className="label">{t("sso.button")}</span><input className="input" value={s.oidc?.label ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, label: e.target.value } })} placeholder="Okta" /></label>
          <label className="block"><span className="label">{t("sso.clientId")}</span><input className="input" value={s.oidc?.clientId ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, clientId: e.target.value.trim() } })} /></label>
          <label className="block"><span className="label">{t("sso.clientSecret")}</span><input className="input" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={oidcSecretSet ? t("int.replace") : ""} /></label>
        </div>
      )}
      <div className="space-y-3 text-sm">
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5" checked={Boolean(s.autoProvision)} onChange={(e) => setS({ ...s, autoProvision: e.target.checked })} /> {t("sso.autoProvision")}</label>
        {s.autoProvision && <label className="ml-7 block max-w-xs"><span className="label">{t("sso.defaultRole")}</span><select className="input" value={s.defaultRole} onChange={(e) => setS({ ...s, defaultRole: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{label(t, "role", r)}</option>)}</select></label>}
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5" checked={Boolean(s.enforce)} onChange={(e) => setS({ ...s, enforce: e.target.checked })} /><span>{t("sso.enforce")}<span className="block text-xs text-muted">{t("sso.enforceHint")}</span></span></label>
      </div>
      <CopyField label={t("sso.callback")} value={callbackUrl} />
      <div>
        <button
          className="btn-primary"
          disabled={busy}
          onClick={() => save(async () => {
            if (secret) await api("/api/settings/secrets", "PATCH", { oidcClientSecret: secret });
            await api("/api/settings/sso", "PATCH", { enforce: Boolean(s.enforce), providers: s.providers ?? [], allowedDomains: s.allowedDomains ?? [], autoProvision: Boolean(s.autoProvision), defaultRole: s.defaultRole ?? "AGENT", microsoftTenantId: s.microsoftTenantId ?? "", oidc: s.oidc ?? {} });
            setSecret("");
          })}
        >
          {t("common.saveChanges")}
        </button>
        {status}
      </div>
    </Section>
  );
}

type Retention = { lostLeadAnonymizeDays: number; spamDeleteDays: number; callRecordingDays: number; messageDays: number; legalHoldYears: number };
const RETENTION = ["lostLeadAnonymizeDays", "spamDeleteDays", "callRecordingDays", "messageDays", "legalHoldYears"] as const;

export function RetentionSettings({ initial }: { initial: Retention }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [r, setR] = useState(initial);
  return (
    <Section title={t("ret.title")} hint={t("ret.hint")}>
      <div className="grid items-end gap-x-3 gap-y-4 sm:grid-cols-2">
        {RETENTION.map((k) => <label key={k} className="block"><span className="label">{t(`ret.${k}`)}</span><input type="number" min={0} className="input" value={r[k]} onChange={(e) => setR({ ...r, [k]: Number(e.target.value) })} /></label>)}
      </div>
      <p className="text-xs text-muted">{t("ret.explain")}</p>
      <div><button className="btn-primary" disabled={busy} onClick={() => save(() => api("/api/settings", "PATCH", { settings: { retention: r } }))}>{t("common.saveChanges")}</button>{status}</div>
    </Section>
  );
}

export function KeyRotation({ current, stored }: { current: number; stored: number | null }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const upToDate = stored === null || stored === current;
  return (
    <Section title={t("keys.title")} hint={t("keys.hint")}>
      <p className="flex flex-wrap items-center gap-2 text-sm">{t("keys.current", { v: current })} {upToDate ? <Badge tone="green">{t("keys.ok")}</Badge> : <Badge tone="amber">{t("keys.old", { v: stored })}</Badge>}</p>
      {!upToDate && <div><button className="btn-secondary" disabled={busy} onClick={() => save(() => api("/api/admin/keys", "POST"), t("keys.done"))}>{busy ? t("common.working") : t("keys.run")}</button>{status}</div>}
    </Section>
  );
}

type FailedJob = { id: string; type: string; attempts: number; lastError: string | null; at: string; leadId: string | null };

/** Jobs that gave up after all retries (messages not sent, calls not placed...), with one-click retry. */
export function FailedJobs({ jobs }: { jobs: FailedJob[] }) {
  const { t } = useT();
  return (
    <Section title={t("jobs.title")} hint={t("jobs.hint")}>
      {jobs.length === 0 ? <p className="text-sm text-muted">{t("jobs.none")}</p> : (
        <ul className="-my-2 divide-y divide-border text-sm">
          {jobs.map((j) => (
            <li key={j.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="font-medium">{label(t, "job", j.type)} {j.leadId && <Link className={`${LINK} ml-2 text-xs`} href={`/app/leads/${j.leadId}`}>{t("jobs.openLead")}</Link>}</div>
                <div className="text-xs text-muted wrap-anywhere">{j.at} · {t("jobs.attempts", { n: j.attempts })}{j.lastError && ` · ${j.lastError}`}</div>
              </div>
              <ActionButton action={() => api(`/api/admin/jobs/${j.id}`, "POST")}>{t("jobs.retry")}</ActionButton>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Agency-wide business rules: default agent commission and the phone country code. */
export function BusinessRules({ agentPct, countryCode }: { agentPct: number; countryCode: string }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [pct, setPct] = useState(agentPct);
  const [cc, setCc] = useState(countryCode);
  return (
    <Section title={t("rules.title")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">{t("rules.commission")}</span><input type="number" step="0.1" min={0} max={20} className="input" value={pct} onChange={(e) => setPct(Number(e.target.value))} /><span className="mt-1 block text-xs text-muted">{t("rules.commissionHint")}</span></label>
        <label className="block"><span className="label">{t("rules.country")}</span><input className="input" inputMode="numeric" maxLength={3} value={cc} onChange={(e) => setCc(e.target.value.replace(/\D/g, ""))} /><span className="mt-1 block text-xs text-muted">{t("rules.countryHint")}</span></label>
      </div>
      <div><button className="btn-primary" disabled={busy} onClick={() => save(() => api("/api/settings", "PATCH", { settings: { commissions: { agentPct: pct }, channels: { countryCode: cc } } }))}>{t("common.saveChanges")}</button>{status}</div>
    </Section>
  );
}
