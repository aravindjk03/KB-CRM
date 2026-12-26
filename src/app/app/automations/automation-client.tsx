"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { api, ErrorText, message, useAsk, useSaver } from "@/components/client";
import { Badge } from "@/components/ui";
import { label } from "@/components/labels";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import type { OrgSettings } from "@/lib/settings";

type Section = keyof Pick<OrgSettings, "automation" | "ai" | "templates">;

function SettingsForm({ section, value, canEdit, children }: { section: Section; value: unknown; canEdit: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const { save, busy, status } = useSaver();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(() => api("/api/settings", "PATCH", { settings: { [section]: value } })); }}>
      <fieldset disabled={!canEdit} className="space-y-4">{children}</fieldset>
      {canEdit && <div><button className="btn-primary" disabled={busy}>{busy ? t("common.working") : t("common.saveChanges")}</button>{status}</div>}
    </form>
  );
}

function Part({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}

const TOGGLES = ["welcomeWhatsapp", "welcomeSms", "welcomeEmail", "aiCallEnabled", "hotLeadTransfer", "whatsappAutoReply"] as const;
const HINTS: Partial<Record<(typeof TOGGLES)[number], Key>> = { welcomeWhatsapp: "auto.welcomeWhatsapp.hint", aiCallEnabled: "auto.aiCallEnabled.hint", whatsappAutoReply: "auto.whatsappAutoReply.hint" };
const RANGE = { aiCallDelaySeconds: [0, 86400], hotScoreThreshold: [1, 100], quietHoursStart: [0, 23], quietHoursEnd: [0, 23], intentAlertOpens: [1, 50], reviveAfterDays: [7, 730], visitReminderHours: [0, 72], visitFeedbackHours: [0, 72] } as const;
const NUMBERS = [
  ["auto.partCalls", ["aiCallDelaySeconds", "hotScoreThreshold"]],
  ["auto.partQuiet", ["quietHoursStart", "quietHoursEnd"]],
  ["auto.partFollow", ["intentAlertOpens", "reviveAfterDays", "visitReminderHours", "visitFeedbackHours"]],
] as const;

export function LeadAutomation({ initial, canEdit }: { initial: OrgSettings["automation"]; canEdit: boolean }) {
  const { t } = useT();
  const [a, setA] = useState(initial);
  const [retry, setRetry] = useState(initial.retryMinutes.join(", "));
  const numbers = (keys: readonly (typeof NUMBERS)[number][1][number][]) => keys.map((k) => (
    <label key={k} className="block"><span className="label">{t(`auto.${k}`)}</span><input type="number" required min={RANGE[k][0]} max={RANGE[k][1]} className="input" value={a[k]} onChange={(e) => setA({ ...a, [k]: Number(e.target.value) })} /></label>
  ));
  return (
    <SettingsForm section="automation" canEdit={canEdit} value={{ ...a, retryMinutes: retry.split(",").map((x) => Number(x.trim())).filter((x) => x > 0) }}>
      <Part title={t("auto.partArrive")} hint={t("auto.partArriveHint")}>
        <ul className="-my-3 divide-y divide-border">
          {TOGGLES.map((k) => (
            <li key={k}>
              <label className="flex items-start gap-3 py-3 text-sm">
                <input type="checkbox" className="mt-0.5" checked={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.checked })} />
                <span><span className="font-medium">{t(`auto.${k}`)}</span>{HINTS[k] && <span className="block text-xs text-muted">{t(HINTS[k])}</span>}</span>
              </label>
            </li>
          ))}
        </ul>
      </Part>
      {NUMBERS.map(([title, keys]) => (
        <Part key={title} title={t(title)}>
          <div className="grid items-end gap-x-3 gap-y-4 sm:grid-cols-2">
            {numbers(keys)}
            {title === "auto.partCalls" && <label className="block sm:col-span-2"><span className="label">{t("auto.retryMinutes")}</span><input className="input" value={retry} onChange={(e) => setRetry(e.target.value)} /></label>}
          </div>
        </Part>
      ))}
    </SettingsForm>
  );
}

const CALL_LANGUAGES = ["en-IN", "hi-IN", "ta-IN", "te-IN", "kn-IN", "mr-IN", "en-US", "en-GB", "en-AU", "ar-AE", "es-ES", "fr-FR"];

export function AssistantSettings({ initial, canEdit }: { initial: OrgSettings["ai"]; canEdit: boolean }) {
  const { t, lang } = useT();
  const [ai, setAi] = useState(initial);
  const [languages, setLanguages] = useState(initial.languages.join(", "));
  const names = new Intl.DisplayNames([lang], { type: "language" });
  return (
    <SettingsForm section="ai" canEdit={canEdit} value={{ ...ai, languages: languages.split(",").map((x) => x.trim()).filter(Boolean) }}>
      <Part title={t("auto.tab.assistant")} hint={t("auto.assistantHint")}>
        <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
          <label className="block"><span className="label">{t("auto.agentName")}</span><input required maxLength={40} className="input" value={ai.agentName} onChange={(e) => setAi({ ...ai, agentName: e.target.value })} /></label>
          <label className="block">
            <span className="label">{t("auto.callLanguage")}</span>
            <select className="input" value={ai.callLanguage} onChange={(e) => setAi({ ...ai, callLanguage: e.target.value })}>
              {[...new Set([...CALL_LANGUAGES, ai.callLanguage])].map((l) => <option key={l} value={l}>{names.of(l) ?? l}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">{t("auto.voice")}</span><input required pattern="[A-Za-z0-9.\-]{2,60}" className="input" value={ai.voice} onChange={(e) => setAi({ ...ai, voice: e.target.value })} placeholder="Polly.Raveena" /></label>
          <label className="block"><span className="label">{t("auto.languages")}</span><input className="input" value={languages} onChange={(e) => setLanguages(e.target.value)} /></label>
          <label className="flex items-start gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={ai.recordCalls} onChange={(e) => setAi({ ...ai, recordCalls: e.target.checked })} />
            <span><span className="font-medium">{t("auto.recordCalls")}</span><span className="block text-xs text-muted">{t("auto.recordCalls.hint")}</span></span>
          </label>
          <label className="block sm:col-span-2"><span className="label">{t("auto.persona")}</span><textarea required maxLength={1000} className="input" rows={5} value={ai.persona} onChange={(e) => setAi({ ...ai, persona: e.target.value })} /></label>
        </div>
      </Part>
    </SettingsForm>
  );
}

const TEMPLATES = ["welcomeWhatsapp", "welcomeSms", "welcomeEmailSubject", "welcomeEmailBody", "missedCall", "visitReminder", "visitFeedback"] as const;

export function TemplateSettings({ initial, canEdit }: { initial: OrgSettings["templates"]; canEdit: boolean }) {
  const { t } = useT();
  const [v, setV] = useState(initial);
  return (
    <SettingsForm section="templates" canEdit={canEdit} value={v}>
      <Part title={t("auto.tab.templates")} hint={t("auto.templatesHint")}>
        <div className="space-y-4">
          {TEMPLATES.map((k) => <label key={k} className="block"><span className="label">{t(`auto.tpl.${k}`)}</span><textarea className="input" rows={k === "welcomeEmailBody" ? 8 : k === "welcomeEmailSubject" ? 1 : 3} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
        </div>
      </Part>
    </SettingsForm>
  );
}

type Step = { delayMinutes: number; channel: "WHATSAPP" | "SMS" | "EMAIL" | "VOICE"; subject?: string; template: string; aiPersonalize: boolean };
type Seq = { id?: string; name: string; trigger: string; active: boolean; steps: Step[]; _count?: { enrollments: number } };

const TRIGGERS = ["lead_created", "no_answer", "visit_completed", "lost", "manual"] as const;
const UNITS = { minute: 1, hour: 60, day: 1440 } as const;
type Unit = keyof typeof UNITS;
const unitOf = (m: number): Unit => (m > 0 && m % 1440 === 0 ? "day" : m > 0 && m % 60 === 0 ? "hour" : "minute");

/** Stored in minutes; written and edited in the largest unit that fits. */
function DelayInput({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const { t } = useT();
  const [unit, setUnit] = useState<Unit>(unitOf(value));
  return (
    <div className="flex gap-2">
      <input type="number" min={0} aria-label={t("auto.wait")} className="input min-w-0 flex-1" value={Math.round((value / UNITS[unit]) * 100) / 100} onChange={(e) => onChange(Math.round(Number(e.target.value) * UNITS[unit]))} />
      <select aria-label={t("auto.waitUnit")} className="input w-auto" value={unit} onChange={(e) => { const u = e.target.value as Unit; onChange(Math.round((value / UNITS[unit]) * UNITS[u])); setUnit(u); }}>
        {(Object.keys(UNITS) as Unit[]).map((u) => <option key={u} value={u}>{t(`auto.unit.${u}`)}</option>)}
      </select>
    </div>
  );
}

export function SequenceEditor({ sequence }: { sequence?: Seq }) {
  const { t, lang } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<Seq>(sequence ?? { name: "", trigger: "lead_created", active: true, steps: [{ delayMinutes: 1440, channel: "WHATSAPP", template: "Hi {{name}}, ", aiPersonalize: true }] });
  const [err, setErr] = useState<string | null>(null);
  if (!sequence && !open) return <button className="btn-secondary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden />{t("auto.newSequence")}</button>;
  const setStep = (i: number, patch: Partial<Step>) => setS({ ...s, steps: s.steps.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const wait = (m: number) => new Intl.NumberFormat(`${lang}-IN`, { style: "unit", unit: unitOf(m), unitDisplay: "long" }).format(m / UNITS[unitOf(m)]);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      setOpen(false);
      router.refresh();
    } catch (e) {
      setErr(message(e));
    }
  };
  return (
    <section className="card">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0 text-sm">
          <h2 className="flex flex-wrap items-center gap-2 font-sans font-semibold">{s.name || t("auto.newSequence")} {sequence && <Badge tone={s.active ? "green" : "gray"}>{s.active ? t("auto.active") : t("auto.paused")}</Badge>}</h2>
          <p className="mt-0.5 text-xs text-muted">{label(t, "auto.trigger", s.trigger)}{sequence?._count && ` · ${t("auto.enrolled", { n: sequence._count.enrollments })}`}</p>
          {!open && (
            <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-xs text-muted">
              {s.steps.map((x, i) => <li key={i}>{t("auto.stepLine", { channel: label(t, "channel", x.channel), wait: wait(x.delayMinutes) })}</li>)}
            </ol>
          )}
        </div>
        <button className="btn-secondary shrink-0" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t("common.close") : t("common.edit")}</button>
      </div>
      {open && (
        <form
          className="space-y-4 border-t border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const payload = { name: s.name, trigger: s.trigger, active: s.active, steps: s.steps };
            void run(() => (sequence?.id ? api(`/api/sequences/${sequence.id}`, "PATCH", payload) : api("/api/sequences", "POST", payload)));
          }}
        >
          <div className="grid items-end gap-3 sm:grid-cols-2">
            <label className="block"><span className="label">{t("leads.fName")}</span><input required className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></label>
            <label className="block"><span className="label">{t("auto.triggerLabel")}</span><select className="input" value={s.trigger} onChange={(e) => setS({ ...s, trigger: e.target.value })}>{TRIGGERS.map((k) => <option key={k} value={k}>{t(`auto.trigger.${k}`)}</option>)}</select></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.active} onChange={(e) => setS({ ...s, active: e.target.checked })} /> {t("auto.activeHint")}</label>
          {s.steps.map((st, i) => (
            <fieldset key={i} className="space-y-3 rounded-md border border-border p-3">
              <legend className="sr-only">{t("auto.step", { n: i + 1 })}</legend>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold" aria-hidden>{t("auto.step", { n: i + 1 })}</span>
                <button type="button" className="btn-ghost -my-2 w-9 px-0" aria-label={t("auto.removeStep", { n: i + 1 })} onClick={() => setS({ ...s, steps: s.steps.filter((_, j) => j !== i) })}><X className="h-4 w-4" aria-hidden /></button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><span className="label">{t("auto.wait")}</span><DelayInput value={st.delayMinutes} onChange={(m) => setStep(i, { delayMinutes: m })} /></div>
                <label className="block"><span className="label">{t("lead.channel")}</span><select className="input" value={st.channel} onChange={(e) => setStep(i, { channel: e.target.value as Step["channel"] })}>{["WHATSAPP", "SMS", "EMAIL", "VOICE"].map((c) => <option key={c} value={c}>{label(t, "channel", c)}</option>)}</select></label>
              </div>
              {st.channel === "EMAIL" && <label className="block"><span className="label">{t("lead.subject")}</span><input className="input" value={st.subject ?? ""} onChange={(e) => setStep(i, { subject: e.target.value })} /></label>}
              {st.channel === "VOICE" ? <p className="text-xs text-muted">{t("auto.voiceStep")}</p> : (
                <>
                  <label className="block"><span className="label">{t("lead.message")}</span><textarea required className="input" rows={3} value={st.template} onChange={(e) => setStep(i, { template: e.target.value })} /></label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.aiPersonalize} onChange={(e) => setStep(i, { aiPersonalize: e.target.checked })} /> {t("auto.personalise")}</label>
                </>
              )}
            </fieldset>
          ))}
          <button type="button" className="btn-secondary" onClick={() => setS({ ...s, steps: [...s.steps, { delayMinutes: 1440, channel: "WHATSAPP", template: "", aiPersonalize: true }] })}><Plus className="h-4 w-4" aria-hidden />{t("auto.addStep")}</button>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
            <button className="btn-primary">{t("auto.saveSequence")}</button>
            {sequence?.id && <button type="button" className="btn-ghost text-rose-700 dark:text-rose-300" onClick={async () => { if (await ask({ title: t("auto.deleteSequence"), body: s.name, ok: t("common.delete"), danger: true })) await run(() => api(`/api/sequences/${sequence.id}`, "DELETE")); }}>{t("common.delete")}</button>}
          </div>
          <ErrorText error={err} />
        </form>
      )}
      {dialog}
    </section>
  );
}
