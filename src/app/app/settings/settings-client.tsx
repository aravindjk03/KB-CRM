"use client";

import { contrastOnWhite } from "@/lib/brand";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ActionButton, CopyField, ErrorText, Modal } from "@/components/client";
import { money } from "@/lib/format";
import { useT } from "@/i18n/client";

function useSaver() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      setMsg("Saved ✔");
      setTimeout(() => setMsg(null), 2000);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const status = (
    <>
      {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
      <ErrorText error={err} />
    </>
  );
  return { save, status };
}

export function General({ org }: { org: { name: string; currency: string; timezone: string; brandColor: string; logoUrl: string | null } }) {
  const { save, status } = useSaver();
  const [brand, setBrand] = useState(org.brandColor);
  return (
    <section className="card p-5">
      <h2 className="mb-4 text-sm font-semibold">Agency</h2>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          save(() => api("/api/settings", "PATCH", f));
        }}
      >
        <label className="block col-span-2"><span className="label">Agency name</span><input name="name" defaultValue={org.name} className="input" /></label>
        <label className="block">
          <span className="label">Currency</span>
          <select name="currency" defaultValue={org.currency} className="input">{["INR", "USD", "AED", "GBP", "EUR", "AUD", "SGD", "CAD"].map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="block"><span className="label">Timezone</span><input name="timezone" defaultValue={org.timezone} className="input" placeholder="Asia/Kolkata" /></label>
        <label className="block"><span className="label">Brand colour</span><input name="brandColor" type="color" value={brand} onChange={(e) => setBrand(e.target.value)} className="input h-10 p-1" />{contrastOnWhite(brand) < 4.5 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">This colour is light: white button text will be hard to read. Try a darker shade.</p>}</label>
        <label className="block"><span className="label">Logo URL</span><input name="logoUrl" type="url" defaultValue={org.logoUrl ?? ""} className="input" /></label>
        <div className="col-span-2"><button className="btn-primary">Save</button>{status}</div>
      </form>
    </section>
  );
}

function ChangePassword() {
  const { t } = useT();
  const { save, status } = useSaver();
  const [done, setDone] = useState(false);
  return (
    <form
      className="mt-6 grid gap-3 border-t border-border pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        setDone(false);
        save(async () => {
          await api("/api/auth/password", "POST", { current: f.get("current"), next: f.get("next") });
          form.reset();
          setDone(true);
        });
      }}
    >
      <h3 className="text-sm font-semibold">{t("profile.password")}</h3>
      <label className="block"><span className="label">{t("profile.current")}</span><input name="current" type="password" required autoComplete="current-password" className="input" /></label>
      <label className="block"><span className="label">{t("profile.new")}</span><input name="next" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
      <div><button className="btn-secondary">{t("profile.update")}</button>{status}</div>
      {done && <p className="text-sm text-emerald-700 dark:text-emerald-300">{t("profile.changed")}</p>}
    </form>
  );
}

export function MyProfile({ user }: { user: { id: string; name: string; phone: string | null; areas: string[]; languages: string[] } }) {
  const { save, status } = useSaver();
  return (
    <section className="card p-5">
      <h2 className="mb-1 text-sm font-semibold">My profile</h2>
      <p className="mb-4 text-xs text-muted">Your phone is used for click-to-call and AI live transfers. Areas & languages drive automatic lead routing.</p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const list = (k: string) => String(f.get(k) || "").split(",").map((s) => s.trim()).filter(Boolean);
          save(() => api(`/api/team/${user.id}`, "PATCH", { name: f.get("name"), phone: f.get("phone") || null, areas: list("areas"), languages: list("languages") }));
        }}
      >
        <label className="block"><span className="label">Name</span><input name="name" defaultValue={user.name} className="input" /></label>
        <label className="block"><span className="label">Mobile (E.164, e.g. +919876543210)</span><input name="phone" defaultValue={user.phone ?? ""} className="input" /></label>
        <label className="block"><span className="label">Areas I cover</span><input name="areas" defaultValue={user.areas.join(", ")} className="input" /></label>
        <label className="block"><span className="label">Languages</span><input name="languages" defaultValue={user.languages.join(", ")} className="input" /></label>
        <div><button className="btn-primary">Save</button>{status}</div>
      </form>
      <ChangePassword />
    </section>
  );
}

const SECRET_FIELDS: { key: string; label: string; help: string; group: string }[] = [
  { key: "anthropicApiKey", label: "Anthropic API key", help: "Powers the AI voice agent, WhatsApp assistant, scoring, summaries, briefings.", group: "AI" },
  { key: "twilioAccountSid", label: "Twilio Account SID", help: "Voice calls, SMS and WhatsApp.", group: "Calling & messaging" },
  { key: "twilioAuthToken", label: "Twilio Auth Token", help: "Also used to verify webhook signatures.", group: "Calling & messaging" },
  { key: "smtpUrl", label: "SMTP URL", help: "e.g. smtps://user:pass@smtp.gmail.com:465 or your SES/SendGrid/Resend SMTP.", group: "Email" },
  { key: "facebookPageToken", label: "Facebook Page access token", help: "With leads_retrieval permission.", group: "Facebook / Instagram lead ads" },
  { key: "facebookVerifyToken", label: "Facebook webhook verify token", help: "Any string; paste the same in Meta's webhook setup.", group: "Facebook / Instagram lead ads" },
];

export function Integrations({ status, channels, urls }: { status: Record<string, boolean>; channels: { twilioPhoneNumber?: string; twilioWhatsappNumber?: string; emailFrom?: string }; urls: { voiceInbound: string; messaging: string; facebook: string } }) {
  const { save, status: st } = useSaver();
  const [vals, setVals] = useState<Record<string, string>>({});
  const groups = [...new Set(SECRET_FIELDS.map((f) => f.group))];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card space-y-5 p-5">
        <div>
          <h2 className="text-sm font-semibold">Credentials</h2>
          <p className="text-xs text-muted">Encrypted at rest (AES-256-GCM) and never shown again. Leave blank to keep the current value or to use the platform default.</p>
        </div>
        {groups.map((g) => (
          <div key={g} className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">{g}</div>
            {SECRET_FIELDS.filter((f) => f.group === g).map((f) => (
              <div key={f.key}>
                <label className="label flex items-center gap-2">
                  {f.label}
                  {status[f.key] ? <span className="text-emerald-700 dark:text-emerald-300">● your key</span> : status[`${f.key}_platform`] ? <span className="text-sky-700 dark:text-sky-300">● platform default</span> : <span className="text-amber-700 dark:text-amber-300">○ not set</span>}
                </label>
                <input type="password" autoComplete="off" aria-label={f.label} className="input" placeholder={status[f.key] ? "•••••••• (set — type to replace)" : ""} value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                <p className="mt-1 text-[11px] text-muted">{f.help}</p>
              </div>
            ))}
          </div>
        ))}
        <div>
          <button className="btn-primary" onClick={() => save(async () => { await api("/api/settings/secrets", "PATCH", Object.fromEntries(Object.entries(vals).filter(([, v]) => v))); setVals({}); })}>Save credentials</button>
          {st}
        </div>
      </section>
      <div className="space-y-6">
        <ChannelNumbers channels={channels} />
        <section className="card space-y-3 p-5">
          <h2 className="text-sm font-semibold">Webhook URLs to paste into Twilio / Meta</h2>
          <CopyField label="Twilio number → Voice: “A call comes in” (POST)" value={urls.voiceInbound} />
          <CopyField label="Twilio number & WhatsApp sender → Messaging: “A message comes in” (POST)" value={urls.messaging} />
          <CopyField label="Meta app → Webhooks → Page → leadgen" value={urls.facebook} />
          <p className="text-xs text-muted">Property portals (99acres, MagicBricks, Housing, Zillow…): forward their lead e-mails to a parser like Zapier/Make and POST to the REST API, or use their CRM webhook pointed at <code>/api/v1/leads</code>.</p>
        </section>
      </div>
    </div>
  );
}

function ChannelNumbers({ channels }: { channels: { twilioPhoneNumber?: string; twilioWhatsappNumber?: string; emailFrom?: string } }) {
  const { save, status } = useSaver();
  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold">Sender numbers & email</h2>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          save(() => api("/api/settings", "PATCH", { settings: { channels: f } }));
        }}
      >
        <label className="block"><span className="label">Calling / SMS number (E.164)</span><input name="twilioPhoneNumber" defaultValue={channels.twilioPhoneNumber ?? ""} className="input" placeholder="+14155550123" /></label>
        <label className="block"><span className="label">WhatsApp sender (E.164)</span><input name="twilioWhatsappNumber" defaultValue={channels.twilioWhatsappNumber ?? ""} className="input" placeholder="+14155238886" /></label>
        <label className="block"><span className="label">Email “from” address</span><input name="emailFrom" type="email" defaultValue={channels.emailFrom ?? ""} className="input" placeholder="hello@youragency.com" /></label>
        <p className="text-[11px] text-muted">Leave blank to use the platform’s shared numbers (SaaS mode).</p>
        <button className="btn-primary">Save</button>
        {status}
      </form>
    </section>
  );
}

type TeamUser = { id: string; name: string; email: string; phone: string | null; role: string; active: boolean; areas: string[]; languages: string[] };

export function Team({ users, meId }: { users: TeamUser[]; meId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Team ({users.filter((u) => u.active).length} active)</h2>
        <button className="btn-primary" onClick={() => setOpen(true)}>+ Add member</button>
      </div>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-2">Name</th><th>Role</th><th>Phone</th><th>Areas</th><th></th></tr></thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td className="py-2"><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.email}</div></td>
                <td>
                  {u.role === "OWNER" || u.id === meId ? u.role.toLowerCase() : (
                    <select className="rounded border border-border bg-card px-1 py-0.5 text-xs" defaultValue={u.role} onChange={async (e) => { await api(`/api/team/${u.id}`, "PATCH", { role: e.target.value }); router.refresh(); }}>
                      {["ADMIN", "MANAGER", "AGENT", "TELECALLER"].map((r) => <option key={r}>{r}</option>)}
                    </select>
                  )}
                </td>
                <td className="text-xs">{u.phone ?? "—"}</td>
                <td className="text-xs">{u.areas.join(", ") || "—"}</td>
                <td className="text-right">
                  {u.role !== "OWNER" && u.id !== meId && (
                    <span className="inline-flex gap-1">
                      <ActionButton
                        className="btn-ghost text-xs"
                        action={async () => {
                          const pw = window.prompt(t("team.resetPrompt"));
                          if (!pw) return;
                          await api(`/api/team/${u.id}/password`, "POST", { password: pw });
                          window.alert(t("team.resetDone"));
                        }}
                      >
                        {t("team.resetPw")}
                      </ActionButton>
                      <ActionButton className="btn-ghost text-xs" action={() => api(`/api/team/${u.id}`, "PATCH", { active: !u.active })}>{u.active ? "Deactivate" : "Reactivate"}</ActionButton>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add team member">
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const list = (k: string) => String(f.get(k) || "").split(",").map((s) => s.trim()).filter(Boolean);
            try {
              await api("/api/team", "POST", { name: f.get("name"), email: f.get("email"), phone: f.get("phone") || undefined, role: f.get("role"), password: f.get("password"), areas: list("areas"), languages: list("languages") });
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          <label className="block col-span-2"><span className="label">Name</span><input name="name" required className="input" /></label>
          <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" /></label>
          <label className="block"><span className="label">Mobile</span><input name="phone" className="input" /></label>
          <label className="block"><span className="label">Role</span><select name="role" className="input" defaultValue="AGENT">{["AGENT", "TELECALLER", "MANAGER", "ADMIN"].map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="block"><span className="label">Temporary password</span><input name="password" type="text" minLength={8} required className="input" /></label>
          <label className="block col-span-2"><span className="label">Areas (for routing)</span><input name="areas" className="input" /></label>
          <label className="block col-span-2"><span className="label">Languages</span><input name="languages" className="input" /></label>
          <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full">Add member</button></div>
        </form>
      </Modal>
    </section>
  );
}

export function ApiKeys({ keys }: { keys: { id: string; name: string; prefix: string; lastUsedAt: string | null }[] }) {
  const router = useRouter();
  const [newKey, setNewKey] = useState<string | null>(null);
  const [name, setName] = useState("");
  return (
    <div className="space-y-3">
      {newKey && <div className="rounded-lg bg-amber-100 p-3 text-amber-900"><p className="mb-2 text-xs font-medium">Copy this key now — it won’t be shown again.</p><CopyField value={newKey} /></div>}
      <ul className="space-y-2 text-sm">
        {keys.map((k) => (
          <li key={k.id} className="flex items-center justify-between gap-2">
            <span><b>{k.name}</b> <code className="text-xs text-muted">{k.prefix}…</code> <span className="text-xs text-muted">{k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "never used"}</span></span>
            <ActionButton className="btn-ghost text-xs text-red-700 dark:text-red-300" confirm="Revoke this key? Integrations using it will stop working." action={() => api(`/api/apikeys/${k.id}`, "DELETE")}>Revoke</ActionButton>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className="input" placeholder="Key name, e.g. Website" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={!name} onClick={async () => { const r = await api<{ key: string }>("/api/apikeys", "POST", { name }); setNewKey(r.key); setName(""); router.refresh(); }}>Create key</button>
      </div>
    </div>
  );
}

export function Webhooks({ hooks }: { hooks: { id: string; url: string; events: string[]; secret: string }[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {hooks.map((h) => (
        <div key={h.id} className="rounded-lg border border-border p-3 text-sm">
          <div className="flex items-center justify-between gap-2"><code className="break-all text-xs">{h.url}</code><ActionButton className="btn-ghost text-xs text-red-700 dark:text-red-300" action={() => api(`/api/webhook-endpoints/${h.id}`, "DELETE")}>Delete</ActionButton></div>
          <div className="mt-2"><CopyField label="Signing secret" value={h.secret} /></div>
        </div>
      ))}
      <div className="flex gap-2">
        <input className="input" placeholder="https://your-app.com/hooks/proppulse" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={!url} onClick={async () => { setErr(null); try { await api("/api/webhook-endpoints", "POST", { url }); setUrl(""); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }}>Add</button>
      </div>
      <ErrorText error={err} />
    </div>
  );
}

type PlanView = { id: string; name: string; price: number; currency: string; features: string[]; users: number; leads: number; aiCalls: number };

export function Billing({ plans, current, hasCustomer }: { plans: PlanView[]; current: string; hasCustomer: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  const go = async (url: string, body?: unknown) => {
    setErr(null);
    try {
      const r = await api<{ url: string }>(url, "POST", body);
      window.location.assign(r.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`card p-5 ${current === p.id ? "ring-2 ring-brand" : ""}`}>
            <h3 className="font-semibold">{p.name}</h3>
            <p className="mt-1 text-2xl font-bold">{money(p.price, p.currency)}<span className="text-sm font-normal text-muted">/month</span></p>
            <p className="mt-1 text-xs text-muted">{p.users} users · {p.leads.toLocaleString()} leads · {p.aiCalls.toLocaleString()} AI calls / month</p>
            <ul className="mt-3 space-y-1 text-sm">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
            <button className={`mt-4 w-full ${current === p.id ? "btn-secondary" : "btn-primary"}`} disabled={current === p.id} onClick={() => go("/api/billing/checkout", { plan: p.id })}>{current === p.id ? "Current plan" : "Choose"}</button>
          </div>
        ))}
      </div>
      {hasCustomer && <button className="btn-secondary mt-4" onClick={() => go("/api/billing/portal")}>Manage subscription & invoices</button>}
      <ErrorText error={err} />
    </div>
  );
}
