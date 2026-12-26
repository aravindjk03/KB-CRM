"use client";

import { contrastOnWhite } from "@/lib/brand";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { api, ActionButton, CopyField, ErrorText, Menu, message, Modal, useAsk, useSaver } from "@/components/client";
import { Badge, TABLE } from "@/components/ui";
import { label } from "@/components/labels";
import { money } from "@/lib/format";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

function Section({ title, hint, children, ...props }: { title: string; hint?: string; children: React.ReactNode; "data-tour"?: string }) {
  return (
    <section className="card" {...props}>
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}

const list = (f: FormData, k: string) => String(f.get(k) || "").split(",").map((s) => s.trim()).filter(Boolean);
const ROLES = ["AGENT", "TELECALLER", "MANAGER", "ADMIN"];

export function General({ org }: { org: { name: string; currency: string; timezone: string; brandColor: string; logoUrl: string | null } }) {
  const { t, lang } = useT();
  const { save, busy, status } = useSaver();
  const [brand, setBrand] = useState(org.brandColor);
  const currency = new Intl.DisplayNames([lang], { type: "currency" });
  return (
    <Section title={t("set.agency")}>
      <form
        className="grid gap-x-3 gap-y-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          void save(() => api("/api/settings", "PATCH", { ...f, logoUrl: f.logoUrl || null }));
        }}
      >
        <label className="block sm:col-span-2"><span className="label">{t("set.agencyName")}</span><input name="name" required minLength={2} defaultValue={org.name} className="input" /></label>
        <label className="block">
          <span className="label">{t("set.currency")}</span>
          <select name="currency" defaultValue={org.currency} className="input">{["INR", "USD", "AED", "GBP", "EUR", "AUD", "SGD", "CAD"].map((c) => <option key={c} value={c}>{c} ({currency.of(c)})</option>)}</select>
        </label>
        <label className="block"><span className="label">{t("set.timezone")}</span><input name="timezone" required defaultValue={org.timezone} className="input" placeholder="Asia/Kolkata" /></label>
        <label className="block"><span className="label">{t("set.brandColor")}</span><input name="brandColor" type="color" value={brand} onChange={(e) => setBrand(e.target.value)} className="input h-10 p-1" />{contrastOnWhite(brand) < 4.5 && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{t("set.brandLight")}</p>}</label>
        <label className="block"><span className="label">{t("set.logo")}</span><input name="logoUrl" type="url" defaultValue={org.logoUrl ?? ""} className="input" placeholder="https://" /></label>
        <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{t("common.saveChanges")}</button>{status}</div>
      </form>
    </Section>
  );
}

function ChangePassword() {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  return (
    <Section title={t("profile.password")}>
      <form
        className="grid gap-x-3 gap-y-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          void save(async () => {
            await api("/api/auth/password", "POST", { current: f.get("current"), next: f.get("next") });
            form.reset();
          }, t("profile.changed"));
        }}
      >
        <label className="block"><span className="label">{t("profile.current")}</span><input name="current" type="password" required autoComplete="current-password" className="input" /></label>
        <label className="block"><span className="label">{t("profile.new")}</span><input name="next" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
        <div className="sm:col-span-2"><button className="btn-secondary" disabled={busy}>{t("profile.update")}</button>{status}</div>
      </form>
    </Section>
  );
}

export function MyProfile({ user }: { user: { id: string; name: string; phone: string | null; areas: string[]; languages: string[] } }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  return (
    <div className="space-y-4">
      <Section title={t("set.profile")} hint={t("set.profileHint")}>
        <form
          className="grid gap-x-3 gap-y-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void save(() => api(`/api/team/${user.id}`, "PATCH", { name: f.get("name"), phone: f.get("phone") || null, areas: list(f, "areas"), languages: list(f, "languages") }));
          }}
        >
          <label className="block"><span className="label">{t("leads.fName")}</span><input name="name" required defaultValue={user.name} className="input" /></label>
          <label className="block"><span className="label">{t("set.mobile")}</span><input name="phone" type="tel" defaultValue={user.phone ?? ""} className="input" placeholder="+919876543210" /></label>
          <label className="block"><span className="label">{t("set.areas")}</span><input name="areas" defaultValue={user.areas.join(", ")} className="input" /></label>
          <label className="block"><span className="label">{t("set.languages")}</span><input name="languages" defaultValue={user.languages.join(", ")} className="input" /></label>
          <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{t("common.saveChanges")}</button>{status}</div>
        </form>
      </Section>
      <ChangePassword />
    </div>
  );
}

const SECRETS: { title: Key; hint: Key; fields: { key: string; label: string }[] }[] = [
  { title: "int.calling", hint: "int.callingHint", fields: [{ key: "twilioAccountSid", label: "Twilio Account SID" }, { key: "twilioAuthToken", label: "Twilio Auth Token" }] },
  { title: "int.email", hint: "int.emailHint", fields: [{ key: "smtpUrl", label: "SMTP URL" }] },
  { title: "int.assistant", hint: "int.assistantHint", fields: [{ key: "anthropicApiKey", label: "Anthropic API key" }] },
  { title: "int.meta", hint: "int.metaHint", fields: [{ key: "facebookPageToken", label: "Facebook Page access token" }, { key: "facebookVerifyToken", label: "Facebook webhook verify token" }] },
];

export function Integrations({ status, channels, urls }: { status: Record<string, boolean>; channels: { twilioPhoneNumber?: string; twilioWhatsappNumber?: string; emailFrom?: string }; urls: { voiceInbound: string; messaging: string; facebook: string } }) {
  const { t } = useT();
  const { save, busy, status: st } = useSaver();
  const [vals, setVals] = useState<Record<string, string>>({});
  const state = (k: string) => (status[k] ? <Badge tone="green">{t("int.set")}</Badge> : status[`${k}_platform`] ? <Badge>{t("int.shared")}</Badge> : <Badge tone="amber">{t("int.notSet")}</Badge>);
  const changed = Object.values(vals).some(Boolean);
  return (
    <>
      <Section data-tour="integrations" title={t("int.title")} hint={t("int.titleHint")}>
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            void save(async () => {
              await api("/api/settings/secrets", "PATCH", Object.fromEntries(Object.entries(vals).filter(([, v]) => v)));
              setVals({});
            });
          }}
        >
          {SECRETS.map((g) => (
            <fieldset key={g.title}>
              <legend className="text-sm font-medium">{t(g.title)}</legend>
              <p className="mb-3 text-xs text-muted">{t(g.hint)}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.fields.map((f) => (
                  <div key={f.key}>
                    <label htmlFor={f.key} className="mb-1 flex min-h-6 flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted">{f.label} {state(f.key)}</label>
                    <input id={f.key} type="password" autoComplete="off" className="input" placeholder={status[f.key] ? t("int.replace") : ""} value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <div><button className="btn-primary" disabled={busy || !changed}>{t("int.save")}</button>{st}</div>
        </form>
      </Section>
      <ChannelNumbers channels={channels} />
      <Section title={t("int.urls")} hint={t("int.urlsHint")}>
        <div className="space-y-3">
          <CopyField label={t("int.urlVoice")} value={urls.voiceInbound} />
          <CopyField label={t("int.urlMessage")} value={urls.messaging} />
          <CopyField label={t("int.urlMeta")} value={urls.facebook} />
          <p className="text-xs text-muted">{t("int.portals")} <code>/api/v1/leads</code></p>
        </div>
      </Section>
    </>
  );
}

function ChannelNumbers({ channels }: { channels: { twilioPhoneNumber?: string; twilioWhatsappNumber?: string; emailFrom?: string } }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  return (
    <Section title={t("int.senders")} hint={t("int.sendersHint")}>
      <form
        className="grid gap-x-3 gap-y-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          void save(() => api("/api/settings", "PATCH", { settings: { channels: f } }));
        }}
      >
        <label className="block"><span className="label">{t("int.phone")}</span><input name="twilioPhoneNumber" type="tel" defaultValue={channels.twilioPhoneNumber ?? ""} className="input" placeholder="+14155550123" /></label>
        <label className="block"><span className="label">{t("int.whatsapp")}</span><input name="twilioWhatsappNumber" type="tel" defaultValue={channels.twilioWhatsappNumber ?? ""} className="input" placeholder="+14155238886" /></label>
        <label className="block"><span className="label">{t("int.from")}</span><input name="emailFrom" type="email" defaultValue={channels.emailFrom ?? ""} className="input" placeholder="hello@youragency.com" /></label>
        <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{t("common.saveChanges")}</button>{status}</div>
      </form>
    </Section>
  );
}

type TeamUser = { id: string; name: string; email: string; phone: string | null; role: string; active: boolean; areas: string[]; languages: string[] };

export function Team({ users, meId }: { users: TeamUser[]; meId: string }) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const { save, status } = useSaver();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reset = async (u: TeamUser) => {
    const a = await ask({ title: t("team.resetPw"), body: u.name, fields: [{ name: "password", label: t("team.resetPrompt"), required: true, minLength: 8 }], ok: t("team.resetPw") });
    if (a?.password) await save(() => api(`/api/team/${u.id}/password`, "POST", { password: a.password }), t("team.resetDone"));
  };
  const setActive = async (u: TeamUser) => {
    if (u.active && !(await ask({ title: t("team.deactivate"), body: t("team.deactivateBody", { name: u.name }), ok: t("team.deactivate"), danger: true }))) return;
    await save(() => api(`/api/team/${u.id}`, "PATCH", { active: !u.active }));
  };
  const locked = (u: TeamUser) => u.role === "OWNER" || u.id === meId;
  const role = (u: TeamUser) => locked(u) ? label(t, "role", u.role) : (
    <select aria-label={`${t("team.role")}: ${u.name}`} className="input w-auto py-1! text-sm" defaultValue={u.role} onChange={(e) => void save(() => api(`/api/team/${u.id}`, "PATCH", { role: e.target.value }))}>
      {ROLES.map((r) => <option key={r} value={r}>{label(t, "role", r)}</option>)}
    </select>
  );
  const menu = (u: TeamUser) => !locked(u) && <Menu items={[{ label: t("team.resetPw"), onSelect: () => void reset(u) }, { label: u.active ? t("team.deactivate") : t("team.reactivate"), onSelect: () => void setActive(u), danger: u.active }]} />;
  return (
    <section className="card">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 className="text-sm font-semibold">{t("settings.team")}<span className="ml-2 font-sans font-normal text-muted">{t("team.active", { n: users.filter((u) => u.active).length })}</span></h2>
        <button data-tour="team-add" className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden />{t("team.add")}</button>
      </div>
      <div className="px-4 empty:hidden">{status}</div>
      <ul className="divide-y divide-border md:hidden">
        {users.map((u) => (
          <li key={u.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
            <div className="min-w-0 space-y-1"><div className="font-medium">{u.name} {!u.active && <Badge>{t("team.inactive")}</Badge>}</div><div className="truncate text-xs text-muted">{u.email}</div>{u.phone && <div className="text-xs text-muted">{u.phone}</div>}<div>{role(u)}</div></div>
            {menu(u)}
          </li>
        ))}
      </ul>
      <table className={`${TABLE} hidden md:table`}>
        <thead><tr><th>{t("leads.fName")}</th><th>{t("team.role")}</th><th>{t("leads.fPhone")}</th><th>{t("team.areas")}</th><th><span className="sr-only">{t("common.moreActions")}</span></th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td><div className="font-medium">{u.name} {!u.active && <Badge>{t("team.inactive")}</Badge>}</div><div className="text-xs text-muted">{u.email}</div></td>
              <td>{role(u)}</td>
              <td className="whitespace-nowrap">{u.phone ?? <span className="text-muted">{t("common.notSet")}</span>}</td>
              <td>{u.areas.join(", ") || <span className="text-muted">{t("common.notSet")}</span>}</td>
              <td className="text-right"><div className="flex justify-end">{menu(u)}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
      {dialog}
      <Modal open={open} onClose={() => setOpen(false)} title={t("team.add")}>
        <form
          className="grid grid-cols-2 gap-x-3 gap-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setErr(null);
            try {
              await api("/api/team", "POST", { name: f.get("name"), email: f.get("email"), phone: f.get("phone") || undefined, role: f.get("role"), password: f.get("password"), areas: list(f, "areas"), languages: list(f, "languages") });
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(message(x));
            }
          }}
        >
          <label className="col-span-2 block"><span className="label">{t("leads.fName")} *</span><input name="name" required className="input" /></label>
          <label className="block"><span className="label">{t("leads.fEmail")} *</span><input name="email" type="email" required className="input" /></label>
          <label className="block"><span className="label">{t("set.mobile")}</span><input name="phone" type="tel" className="input" /></label>
          <label className="block"><span className="label">{t("team.role")}</span><select name="role" className="input" defaultValue="AGENT">{ROLES.map((r) => <option key={r} value={r}>{label(t, "role", r)}</option>)}</select></label>
          <label className="block"><span className="label">{t("team.tempPassword")} *</span><input name="password" type="text" autoComplete="off" minLength={8} required className="input" /></label>
          <label className="col-span-2 block"><span className="label">{t("set.areas")}</span><input name="areas" className="input" /></label>
          <label className="col-span-2 block"><span className="label">{t("set.languages")}</span><input name="languages" className="input" /></label>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary mt-1 w-full">{t("team.add")}</button></div>
        </form>
      </Modal>
    </section>
  );
}

export function ApiKeys({ keys }: { keys: { id: string; name: string; prefix: string; lastUsed: string | null }[] }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [newKey, setNewKey] = useState<string | null>(null);
  const [name, setName] = useState("");
  return (
    <div className="space-y-3">
      {newKey && <div role="status" className="rounded-md border border-border-strong p-3"><p className="mb-2 text-sm font-medium">{t("dev.keyOnce")}</p><CopyField value={newKey} label={t("dev.key")} /></div>}
      {keys.length > 0 && (
        <ul className="divide-y divide-border border-y border-border text-sm">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0"><span className="font-medium">{k.name}</span><span className="block text-xs text-muted"><code>{k.prefix}…</code> · {k.lastUsed ? t("dev.used", { date: k.lastUsed }) : t("dev.neverUsed")}</span></span>
              <ActionButton className="btn-ghost text-rose-700 dark:text-rose-300" danger confirm={t("dev.revokeConfirm")} action={() => api(`/api/apikeys/${k.id}`, "DELETE")}>{t("dev.revoke")}</ActionButton>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(async () => {
            setNewKey((await api<{ key: string }>("/api/apikeys", "POST", { name })).key);
            setName("");
          }, "");
        }}
      >
        <label className="block min-w-48 flex-1"><span className="label">{t("dev.keyName")}</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn-secondary shrink-0" disabled={!name || busy}>{t("dev.createKey")}</button>
      </form>
      {status}
    </div>
  );
}

export function Webhooks({ hooks }: { hooks: { id: string; url: string; events: string[]; secret: string }[] }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  const [url, setUrl] = useState("");
  return (
    <div className="space-y-3">
      {hooks.map((h) => (
        <div key={h.id} className="rounded-md border border-border p-3 text-sm">
          <div className="flex items-center justify-between gap-2"><code className="text-xs break-all">{h.url}</code><ActionButton className="btn-ghost text-rose-700 dark:text-rose-300" danger confirm={t("dev.deleteWebhook")} action={() => api(`/api/webhook-endpoints/${h.id}`, "DELETE")}>{t("common.delete")}</ActionButton></div>
          <div className="mt-2"><CopyField label={t("dev.secret")} value={h.secret} /></div>
        </div>
      ))}
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save(async () => { await api("/api/webhook-endpoints", "POST", { url }); setUrl(""); }); }}>
        <label className="block min-w-48 flex-1"><span className="label">{t("dev.webhookUrl")}</span><input type="url" className="input" placeholder="https://your-app.com/hooks/proppulse" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <button className="btn-secondary shrink-0" disabled={!url || busy}>{t("common.add")}</button>
      </form>
      {status}
    </div>
  );
}

type PlanView = { id: string; name: string; price: number; currency: string; features: string[]; users: number; leads: number; aiCalls: number };

export function Billing({ plans, current, hasCustomer }: { plans: PlanView[]; current: string; hasCustomer: boolean }) {
  const { t } = useT();
  const [err, setErr] = useState<string | null>(null);
  const go = async (url: string, body?: unknown) => {
    setErr(null);
    try {
      const r = await api<{ url: string }>(url, "POST", body);
      window.location.assign(r.url);
    } catch (e) {
      setErr(message(e));
    }
  };
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <section key={p.id} className={`card flex flex-col p-5 ${current === p.id ? "border-foreground" : ""}`}>
            <h3 className="font-semibold">{p.name}</h3>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{money(p.price, p.currency)}<span className="text-sm font-normal text-muted">{t("props.perMonth")}</span></p>
            <p className="mt-1 text-xs text-muted">{t("billing.planLimits", { users: p.users.toLocaleString("en-IN"), leads: p.leads.toLocaleString("en-IN"), calls: p.aiCalls.toLocaleString("en-IN") })}</p>
            <ul className="mt-3 mb-4 list-disc space-y-1 pl-4 text-sm">{p.features.map((f, n) => <li key={f}>{t(`land.plan.${p.id}.${n}` as Key)}</li>)}</ul>
            <button className={`mt-auto w-full ${p.id === "GROWTH" && current !== p.id ? "btn-primary" : "btn-secondary"}`} disabled={current === p.id} onClick={() => go("/api/billing/checkout", { plan: p.id })}>{current === p.id ? t("billing.current") : t("billing.choose", { plan: p.name })}</button>
          </section>
        ))}
      </div>
      {hasCustomer && <button className="btn-secondary mt-4" onClick={() => go("/api/billing/portal")}>{t("billing.manage")}</button>}
      <ErrorText error={err} />
    </div>
  );
}
