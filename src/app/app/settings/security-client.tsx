"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { api, CopyField, ErrorText } from "@/components/client";

type Sso = { enforce?: boolean; providers?: string[]; allowedDomains?: string[]; autoProvision?: boolean; defaultRole?: string; microsoftTenantId?: string; oidc?: { issuer?: string; clientId?: string; label?: string } };

export function SsoSettings({ initial, platform, callbackUrl, oidcSecretSet }: { initial: Sso; platform: string[]; callbackUrl: string; oidcSecretSet: boolean }) {
  const router = useRouter();
  const [s, setS] = useState<Sso>({ providers: [], allowedDomains: [], defaultRole: "AGENT", ...initial, oidc: { issuer: "", clientId: "", label: "", ...(initial.oidc ?? {}) } });
  const [secret, setSecret] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (p: string) => setS({ ...s, providers: s.providers?.includes(p) ? s.providers.filter((x) => x !== p) : [...(s.providers ?? []), p] });
  return (
    <section className="card space-y-4 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4 text-muted" />Single sign-on (SSO)</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {[
          ["google", "Google Workspace", platform.includes("google")],
          ["microsoft", "Microsoft 365 / Entra ID", platform.includes("microsoft")],
          ["oidc", "Other (Okta, Zoho, Auth0, Keycloak, OneLogin…)", true],
        ].map(([id, label, available]) => (
          <label key={id as string} className={`flex items-start gap-2 rounded-md border border-border p-3 text-sm ${available ? "" : "opacity-50"}`}>
            <input type="checkbox" disabled={!available} checked={s.providers?.includes(id as string)} onChange={() => toggle(id as string)} className="mt-0.5" />
            <span>{label as string}{!available && <span className="block text-[11px] text-muted">platform owner must add client ID/secret</span>}</span>
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Company email domains (comma separated)</span><input className="input" value={(s.allowedDomains ?? []).join(", ")} onChange={(e) => setS({ ...s, allowedDomains: e.target.value.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) })} placeholder="abcrealty.com" /></label>
        {s.providers?.includes("microsoft") && <label className="block"><span className="label">Microsoft tenant ID (required)</span><input className="input" value={s.microsoftTenantId ?? ""} onChange={(e) => setS({ ...s, microsoftTenantId: e.target.value.trim() })} placeholder="00000000-0000-0000-0000-000000000000" /></label>}
      </div>
      {s.providers?.includes("oidc") && (
        <div className="grid gap-3 rounded-md bg-background p-3 sm:grid-cols-2">
          <label className="block"><span className="label">Issuer URL</span><input className="input" value={s.oidc?.issuer ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, issuer: e.target.value.trim() } })} placeholder="https://yourco.okta.com" /></label>
          <label className="block"><span className="label">Button label</span><input className="input" value={s.oidc?.label ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, label: e.target.value } })} placeholder="Okta" /></label>
          <label className="block"><span className="label">Client ID</span><input className="input" value={s.oidc?.clientId ?? ""} onChange={(e) => setS({ ...s, oidc: { ...s.oidc, clientId: e.target.value.trim() } })} /></label>
          <label className="block"><span className="label">Client secret {oidcSecretSet && <span className="text-emerald-700 dark:text-emerald-300">● set</span>}</span><input className="input" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={oidcSecretSet ? "•••••••• (type to replace)" : ""} /></label>
        </div>
      )}
      <div className="grid gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(s.autoProvision)} onChange={(e) => setS({ ...s, autoProvision: e.target.checked })} /> Create accounts automatically for people from these domains, as
          <select className="rounded border border-border bg-card px-1 py-0.5 text-xs" value={s.defaultRole} onChange={(e) => setS({ ...s, defaultRole: e.target.value })}>{["AGENT", "TELECALLER", "MANAGER", "ADMIN"].map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(s.enforce)} onChange={(e) => setS({ ...s, enforce: e.target.checked })} /> Require SSO — turn off password login for everyone except the Owner (break-glass)</label>
      </div>
      <CopyField label="Redirect / callback URL to register with your identity provider" value={callbackUrl} />
      <div>
        <button
          className="btn-primary"
          onClick={async () => {
            setErr(null);
            try {
              if (secret) await api("/api/settings/secrets", "PATCH", { oidcClientSecret: secret });
              await api("/api/settings/sso", "PATCH", { enforce: Boolean(s.enforce), providers: s.providers ?? [], allowedDomains: s.allowedDomains ?? [], autoProvision: Boolean(s.autoProvision), defaultRole: s.defaultRole ?? "AGENT", microsoftTenantId: s.microsoftTenantId ?? "", oidc: s.oidc ?? {} });
              setSecret("");
              setMsg("Saved ✔");
              setTimeout(() => setMsg(null), 2000);
              router.refresh();
            } catch (e) {
              setErr(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Save SSO settings
        </button>
        {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
        <ErrorText error={err} />
      </div>
    </section>
  );
}

type Retention = { lostLeadAnonymizeDays: number; spamDeleteDays: number; callRecordingDays: number; messageDays: number; legalHoldYears: number };

export function RetentionSettings({ initial }: { initial: Retention }) {
  const [r, setR] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const field = (k: keyof Retention, label: string, unit: string) => (
    <label className="block"><span className="label">{label}</span><div className="flex items-center gap-2"><input type="number" min={0} className="input" value={r[k]} onChange={(e) => setR({ ...r, [k]: Number(e.target.value) })} /><span className="text-xs text-muted">{unit}</span></div></label>
  );
  return (
    <section className="card space-y-4 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-muted" />Data retention (runs automatically every night)</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("lostLeadAnonymizeDays", "Anonymise lost leads after", "days inactive (0 = never)")}
        {field("spamDeleteDays", "Delete spam leads after", "days")}
        {field("callRecordingDays", "Delete call recordings & transcripts after", "days")}
        {field("messageDays", "Redact message history after", "days")}
        {field("legalHoldYears", "Keep booked / won deals (legal hold)", "years")}
      </div>
      <p className="text-xs text-muted">Anonymising removes name, phone, email, messages and recordings but keeps the anonymous deal record, so reports stay accurate. Deals under legal hold are kept until the hold ends, then cleaned automatically.</p>
      <div>
        <button className="btn-primary" onClick={async () => { setErr(null); try { await api("/api/settings", "PATCH", { settings: { retention: r } }); setMsg("Saved ✔"); setTimeout(() => setMsg(null), 2000); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }}>Save retention rules</button>
        {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
        <ErrorText error={err} />
      </div>
    </section>
  );
}

export function KeyRotation({ current, stored }: { current: number; stored: number | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const upToDate = stored === null || stored === current;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><RefreshCw className="h-4 w-4 text-muted" />Encryption key rotation</h2>
      <p className="text-sm">Current key: <b>v{current}</b> · your stored credentials use: <b>{stored === null ? "—" : `v${stored}`}</b> {upToDate ? <span className="text-emerald-700 dark:text-emerald-300">✓ up to date</span> : <span className="text-amber-700 dark:text-amber-300">● older key</span>}</p>
      <p className="text-xs text-muted">To rotate: the platform owner adds a new key first in <code>ENCRYPTION_KEYS</code> (e.g. <code>v2:newsecret,v1:oldsecret</code>) and restarts. Old data stays readable; click below (or wait for the nightly job) to re-encrypt with the new key. No downtime.</p>
      <div>
        <button className="btn-secondary" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { const r = await api<{ updated: number; keyVersion: number }>("/api/admin/keys", "POST"); setMsg(r.updated ? `Re-encrypted with key v${r.keyVersion}` : "Already up to date"); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }}>
          {busy ? "Working…" : "Re-encrypt now"}
        </button>
        {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
        <ErrorText error={err} />
      </div>
    </section>
  );
}

type FailedJob = { id: string; type: string; attempts: number; lastError: string | null; updatedAt: string; leadId: string | null };

/** Jobs that gave up after all retries (messages not sent, calls not placed...), with one-click retry. */
export function FailedJobs({ jobs }: { jobs: FailedJob[] }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold"><RefreshCw className="h-4 w-4 text-muted" />Failed background work ({jobs.length})</h2>
      <p className="mb-3 text-xs text-muted">Things the system tried several times and couldn&apos;t do. The lead&apos;s owner was notified for anything customer-facing.</p>
      <ErrorText error={err} />
      {jobs.length === 0 ? <p className="text-sm text-muted">Nothing failed. ✔</p> : (
        <ul className="divide-y divide-border text-sm">
          {jobs.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="font-medium">{j.type.replace(/_/g, " ")}{j.leadId && <a className="ml-2 text-xs text-brand" href={`/app/leads/${j.leadId}`}>open lead</a>}</div>
                <div className="truncate text-xs text-muted" title={j.lastError ?? ""}>{new Date(j.updatedAt).toLocaleString()} · {j.attempts} attempts · {j.lastError ?? "—"}</div>
              </div>
              <button className="btn-ghost px-2 py-1 text-xs" onClick={async () => { setErr(null); try { await api(`/api/admin/jobs/${j.id}`, "POST"); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }}>Retry</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Agency-wide business rules: default agent commission and the phone country code. */
export function BusinessRules({ agentPct, countryCode }: { agentPct: number; countryCode: string }) {
  const [pct, setPct] = useState(agentPct);
  const [cc, setCc] = useState(countryCode);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-sm font-semibold">Business rules</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Default agent commission (% of deal value)</span><input type="number" step="0.1" min={0} max={20} className="input" value={pct} onChange={(e) => setPct(Number(e.target.value))} /><p className="mt-1 text-xs text-muted">0 = don&apos;t create agent commissions automatically. Channel-partner commission uses each partner&apos;s own rate.</p></label>
        <label className="block"><span className="label">Phone country code</span><input className="input" inputMode="numeric" maxLength={3} placeholder="auto from timezone" value={cc} onChange={(e) => setCc(e.target.value.replace(/\D/g, ""))} /><p className="mt-1 text-xs text-muted">Used for local numbers without a + prefix (e.g. 91 India, 971 UAE, 1 US).</p></label>
      </div>
      <div>
        <button className="btn-primary" onClick={async () => { setErr(null); try { await api("/api/settings", "PATCH", { settings: { commissions: { agentPct: pct }, channels: { countryCode: cc } } }); setMsg("Saved ✔"); setTimeout(() => setMsg(null), 2000); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }}>Save</button>
        {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
        <ErrorText error={err} />
      </div>
    </section>
  );
}
