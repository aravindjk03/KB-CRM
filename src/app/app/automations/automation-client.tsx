"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText } from "@/components/client";
import type { OrgSettings } from "@/lib/settings";

export function AutomationSettings({ settings, canEdit }: { settings: OrgSettings; canEdit: boolean }) {
  const router = useRouter();
  const [a, setA] = useState(settings.automation);
  const [ai, setAi] = useState(settings.ai);
  const [t, setT] = useState(settings.templates);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (k: keyof typeof a, label: string, hint?: string) => (
    <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
      <input type="checkbox" className="mt-0.5" disabled={!canEdit} checked={Boolean(a[k])} onChange={(e) => setA({ ...a, [k]: e.target.checked })} />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
  const num = (k: keyof typeof a, label: string) => (
    <label className="block"><span className="label">{label}</span><input type="number" className="input" disabled={!canEdit} value={Number(a[k])} onChange={(e) => setA({ ...a, [k]: Number(e.target.value) })} /></label>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card space-y-3 p-5">
        <h2 className="text-sm font-semibold">⚡ Speed-to-lead (runs the moment someone registers)</h2>
        {toggle("welcomeWhatsapp", "Instant WhatsApp welcome", "Within seconds, with a personal link to your listings")}
        {toggle("welcomeSms", "Instant SMS welcome")}
        {toggle("welcomeEmail", "Instant email welcome")}
        {toggle("aiCallEnabled", "AI voice agent calls every new lead", "Qualifies budget/area/timeline and books site visits")}
        {toggle("hotLeadTransfer", "Live-transfer hot leads to the assigned agent")}
        {toggle("whatsappAutoReply", "AI assistant answers WhatsApp/SMS replies 24×7", "Grounded in your live inventory; pauses when an agent replies")}
        <div className="grid grid-cols-2 gap-3">
          {num("aiCallDelaySeconds", "AI call delay (seconds)")}
          {num("hotScoreThreshold", "Hot lead score")}
          {num("quietHoursStart", "Quiet hours start (0-23)")}
          {num("quietHoursEnd", "Quiet hours end (0-23)")}
          {num("intentAlertOpens", "Alert after N link opens")}
          {num("reviveAfterDays", "Revive cold leads after (days)")}
          {num("visitReminderHours", "Visit reminder (hours before)")}
          {num("visitFeedbackHours", "Feedback request (hours after)")}
        </div>
        <label className="block">
          <span className="label">Call retry schedule (minutes, comma separated)</span>
          <input className="input" disabled={!canEdit} value={a.retryMinutes.join(", ")} onChange={(e) => setA({ ...a, retryMinutes: e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0) })} />
        </label>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="text-sm font-semibold">🤖 AI agent persona</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Agent name</span><input className="input" disabled={!canEdit} value={ai.agentName} onChange={(e) => setAi({ ...ai, agentName: e.target.value })} /></label>
          <label className="block">
            <span className="label">Call language</span>
            <select className="input" disabled={!canEdit} value={ai.callLanguage} onChange={(e) => setAi({ ...ai, callLanguage: e.target.value })}>
              {["en-IN", "hi-IN", "en-US", "en-GB", "en-AU", "ar-AE", "ta-IN", "te-IN", "kn-IN", "mr-IN", "es-ES", "fr-FR"].map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Voice (Twilio)</span><input className="input" disabled={!canEdit} value={ai.voice} onChange={(e) => setAi({ ...ai, voice: e.target.value })} placeholder="Polly.Raveena" /></label>
          <label className="block"><span className="label">Languages spoken</span><input className="input" disabled={!canEdit} value={ai.languages.join(", ")} onChange={(e) => setAi({ ...ai, languages: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
        </div>
        <label className="block"><span className="label">Persona & instructions</span><textarea className="input" rows={3} disabled={!canEdit} value={ai.persona} onChange={(e) => setAi({ ...ai, persona: e.target.value })} /></label>
        <h2 className="pt-2 text-sm font-semibold">Message templates</h2>
        {(Object.keys(t) as (keyof typeof t)[]).map((k) => (
          <label key={k} className="block"><span className="label">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</span><textarea className="input" rows={2} disabled={!canEdit} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></label>
        ))}
      </section>
      {canEdit && (
        <div className="lg:col-span-2">
          <button
            className="btn-primary"
            onClick={async () => {
              setErr(null);
              try {
                await api("/api/settings", "PATCH", { settings: { automation: a, ai, templates: t } });
                setMsg("Saved ✔");
                setTimeout(() => setMsg(null), 2000);
                router.refresh();
              } catch (e) {
                setErr(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            Save automation settings
          </button>
          {msg && <span className="ml-3 text-sm text-emerald-700 dark:text-emerald-300">{msg}</span>}
          <ErrorText error={err} />
        </div>
      )}
    </div>
  );
}

type Step = { delayMinutes: number; channel: "WHATSAPP" | "SMS" | "EMAIL" | "VOICE"; subject?: string; template: string; aiPersonalize: boolean };
type Seq = { id?: string; name: string; trigger: string; active: boolean; steps: Step[]; _count?: { enrollments: number } };

const TRIGGERS: Record<string, string> = { lead_created: "New lead", no_answer: "Couldn't reach by phone", visit_completed: "After site visit", lost: "Lead marked lost", manual: "Manual" };

function delayLabel(m: number) {
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} d`;
}

export function SequenceEditor({ sequence }: { sequence?: Seq }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<Seq>(sequence ?? { name: "", trigger: "lead_created", active: true, steps: [{ delayMinutes: 1440, channel: "WHATSAPP", template: "Hi {{name}}, ", aiPersonalize: true }] });
  const [err, setErr] = useState<string | null>(null);
  if (!sequence && !open) return <button className="btn-secondary" onClick={() => setOpen(true)}>+ New sequence</button>;
  const setStep = (i: number, patch: Partial<Step>) => setS({ ...s, steps: s.steps.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="text-left" onClick={() => setOpen(!open)}>
          <div className="font-medium">{s.name || "New sequence"} {!s.active && <span className="text-xs text-muted">(paused)</span>}</div>
          <div className="text-xs text-muted">Trigger: {TRIGGERS[s.trigger]} · {s.steps.length} steps ({s.steps.map((x) => `${delayLabel(x.delayMinutes)} ${x.channel.toLowerCase()}`).join(" → ")}){sequence?._count ? ` · ${sequence._count.enrollments} enrolled` : ""}</div>
        </button>
        <button className="btn-ghost text-xs" onClick={() => setOpen(!open)}>{open ? "Close" : "Edit"}</button>
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block"><span className="label">Name</span><input className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></label>
            <label className="block"><span className="label">Trigger</span><select className="input" value={s.trigger} onChange={(e) => setS({ ...s, trigger: e.target.value })}>{Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="flex items-center gap-2 pt-5 text-sm"><input type="checkbox" checked={s.active} onChange={(e) => setS({ ...s, active: e.target.checked })} /> Active</label>
          </div>
          {s.steps.map((st, i) => (
            <div key={i} className="rounded-lg border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-4">
                <label className="block"><span className="label">Wait (minutes after previous)</span><input type="number" min="0" className="input" value={st.delayMinutes} onChange={(e) => setStep(i, { delayMinutes: Number(e.target.value) })} /></label>
                <label className="block"><span className="label">Channel</span><select className="input" value={st.channel} onChange={(e) => setStep(i, { channel: e.target.value as Step["channel"] })}>{["WHATSAPP", "SMS", "EMAIL", "VOICE"].map((c) => <option key={c}>{c}</option>)}</select></label>
                {st.channel === "EMAIL" && <label className="block sm:col-span-2"><span className="label">Subject</span><input className="input" value={st.subject ?? ""} onChange={(e) => setStep(i, { subject: e.target.value })} /></label>}
              </div>
              {st.channel !== "VOICE" ? (
                <textarea className="input mt-2" rows={2} value={st.template} onChange={(e) => setStep(i, { template: e.target.value })} />
              ) : <p className="mt-2 text-xs text-muted">Places an AI qualification call.</p>}
              <div className="mt-2 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={st.aiPersonalize} onChange={(e) => setStep(i, { aiPersonalize: e.target.checked })} /> ✨ AI-personalise per lead</label>
                <button className="text-red-700 dark:text-red-300" onClick={() => setS({ ...s, steps: s.steps.filter((_, j) => j !== i) })}>Remove step</button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={() => setS({ ...s, steps: [...s.steps, { delayMinutes: 1440, channel: "WHATSAPP", template: "", aiPersonalize: true }] })}>+ Step</button>
            <button
              className="btn-primary"
              onClick={async () => {
                setErr(null);
                try {
                  const payload = { name: s.name, trigger: s.trigger, active: s.active, steps: s.steps };
                  if (sequence?.id) await api(`/api/sequences/${sequence.id}`, "PATCH", payload);
                  else await api("/api/sequences", "POST", payload);
                  setOpen(false);
                  router.refresh();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              Save sequence
            </button>
            {sequence?.id && (
              <button className="btn-ghost text-red-700 dark:text-red-300" onClick={async () => { if (confirm("Delete this sequence?")) { await api(`/api/sequences/${sequence.id}`, "DELETE"); router.refresh(); } }}>Delete</button>
            )}
          </div>
          <ErrorText error={err} />
        </div>
      )}
    </section>
  );
}
