"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ActionButton, ErrorText, Modal } from "@/components/client";
import { STAGES, STAGE_LABEL } from "@/lib/format";

type LeadLite = { id: string; name: string; phone: string | null; email: string | null };

export function LeadActions({ lead }: { lead: LeadLite }) {
  const [composer, setComposer] = useState(false);
  const [visit, setVisit] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton className="btn-primary" action={() => api(`/api/leads/${lead.id}/call`, "POST", { mode: "ai" })} confirm={`Start an AI qualification call to ${lead.name} now?`}>
        🤖 AI call
      </ActionButton>
      <ActionButton action={() => api(`/api/leads/${lead.id}/call`, "POST", { mode: "bridge" })} confirm="We'll ring your phone first, then connect you to the lead. Continue?">
        📞 Click-to-call
      </ActionButton>
      {lead.phone && (
        <a className="btn-secondary" href={`https://wa.me/${lead.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp app ↗</a>
      )}
      <button className="btn-secondary" onClick={() => setComposer(true)}>✉️ Message</button>
      <button className="btn-secondary" onClick={() => setVisit(true)}>📅 Book visit</button>
      <Composer open={composer} onClose={() => setComposer(false)} lead={lead} />
      <VisitForm open={visit} onClose={() => setVisit(false)} leadId={lead.id} />
    </div>
  );
}

function Composer({ open, onClose, lead }: { open: boolean; onClose: () => void; lead: LeadLite }) {
  const router = useRouter();
  const [channel, setChannel] = useState<"WHATSAPP" | "SMS" | "EMAIL">("WHATSAPP");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title={`Message ${lead.name}`}>
      <div className="space-y-3">
        <div className="flex gap-1">
          {(["WHATSAPP", "SMS", "EMAIL"] as const).map((c) => (
            <button key={c} className={`btn ${channel === c ? "bg-brand text-white" : "btn-ghost"}`} onClick={() => setChannel(c)}>{c === "WHATSAPP" ? "WhatsApp" : c === "SMS" ? "SMS" : "Email"}</button>
          ))}
        </div>
        {channel === "EMAIL" && <input className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your message…" />
        <div className="flex gap-2">
          <input className="input" placeholder="Goal for AI draft (optional), e.g. book a Saturday visit" value={goal} onChange={(e) => setGoal(e.target.value)} />
          <button
            className="btn-secondary shrink-0"
            disabled={busy !== null}
            onClick={async () => {
              setBusy("draft");
              setErr(null);
              try {
                const r = await api<{ text: string }>(`/api/leads/${lead.id}/draft`, "POST", { channel, goal: goal || undefined });
                setText(r.text);
              } catch (e) {
                setErr(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === "draft" ? "Drafting…" : "✨ AI draft"}
          </button>
        </div>
        <ErrorText error={err} />
        <button
          className="btn-primary w-full"
          disabled={!text.trim() || busy !== null}
          onClick={async () => {
            setBusy("send");
            setErr(null);
            try {
              await api(`/api/leads/${lead.id}/message`, "POST", { channel, body: text, subject: subject || undefined });
              setText("");
              onClose();
              router.refresh();
            } catch (e) {
              setErr(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(null);
            }
          }}
        >
          {busy === "send" ? "Sending…" : "Send"}
        </button>
      </div>
    </Modal>
  );
}

function VisitForm({ open, onClose, leadId }: { open: boolean; onClose: () => void; leadId: string }) {
  const router = useRouter();
  const [when, setWhen] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [props, setProps] = useState<{ id: string; title: string }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open && !props.length) api<{ properties: { id: string; title: string }[] }>("/api/properties", "GET").then((r) => setProps(r.properties)).catch(() => {});
  }, [open, props.length]);
  return (
    <Modal open={open} onClose={onClose} title="Book a site visit">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/leads/${leadId}/visits`, "POST", { scheduledAt: new Date(when).toISOString(), propertyId: propertyId || null });
            onClose();
            router.refresh();
          } catch (x) {
            setErr(x instanceof Error ? x.message : String(x));
          }
        }}
      >
        <div><label className="label">Date & time</label><input type="datetime-local" required className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <div>
          <label className="label">Property</label>
          <select className="input" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">— General consultation —</option>
            {props.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <p className="text-xs text-muted">The lead gets a WhatsApp confirmation, a reminder before the visit, and a feedback request after.</p>
        <ErrorText error={err} />
        <button className="btn-primary w-full">Book visit</button>
      </form>
    </Modal>
  );
}

type SpeechRec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void };

/** Notes, with voice dictation → AI extracts budget/area/stage/tasks into the CRM. */
export function NoteBox({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const rec = useRef<SpeechRec | null>(null);

  function toggleMic() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return setErr("Voice dictation isn't supported in this browser (try Chrome).");
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new Ctor();
    r.lang = navigator.language || "en-IN";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) parts.push(e.results[i][0].transcript);
      setText(parts.join(" "));
    };
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }

  async function save(ai: boolean) {
    setBusy(true);
    setErr(null);
    setInfo(null);
    try {
      if (ai) {
        const r = await api<{ tasks: unknown[] }>(`/api/leads/${leadId}/voice-note`, "POST", { text });
        setInfo(`AI updated the lead${r.tasks.length ? ` and created ${r.tasks.length} task(s)` : ""}.`);
      } else await api(`/api/leads/${leadId}/notes`, "POST", { text });
      setText("");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-4">
      <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder='Add a note — or tap 🎙️ and say: "Met him today, budget 90 lakhs, wants 3BHK in Whitefield, call back Friday 5pm"' />
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={listening ? "btn-danger" : "btn-secondary"} onClick={toggleMic}>{listening ? "■ Stop" : "🎙️ Dictate"}</button>
        <button className="btn-secondary" disabled={!text.trim() || busy} onClick={() => save(false)}>Save note</button>
        <button className="btn-primary" disabled={!text.trim() || busy} onClick={() => save(true)} title="AI reads the note and updates budget, areas, stage and creates follow-up tasks">
          {busy ? "Working…" : "✨ Save & update CRM with AI"}
        </button>
      </div>
      {info && <p className="mt-2 text-sm text-emerald-600">{info}</p>}
      <ErrorText error={err} />
    </section>
  );
}

type FullLead = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  stage: string;
  intent: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  locations: string[];
  propertyTypes: string[];
  bedrooms: number | null;
  timeline: string | null;
  needsLoan: boolean | null;
  assignedToId: string | null;
  doNotContact: boolean;
  consentCall: boolean;
  consentWhatsapp: boolean;
  isSpam: boolean;
  nextFollowUpAt: string | null;
};

export function LeadEditor({ lead, agents, currency }: { lead: FullLead; agents: { id: string; name: string }[]; currency: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold">Requirements & details</h2>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
          const stage = String(f.get("stage"));
          const extra: Record<string, unknown> = {};
          if (stage !== lead.stage && stage === "CLOSED_LOST") extra.lostReason = window.prompt("Why was it lost?") || "not specified";
          if (stage !== lead.stage && (stage === "CLOSED_WON" || stage === "BOOKED")) {
            const v = window.prompt(`Deal value (${currency})?`, String(lead.budgetMax ?? ""));
            if (v) extra.dealValue = Number(v.replace(/\D/g, ""));
          }
          setErr(null);
          try {
            await api(`/api/leads/${lead.id}`, "PATCH", {
              name: f.get("name"),
              phone: f.get("phone") || null,
              email: f.get("email") || null,
              stage,
              intent: f.get("intent") || null,
              budgetMin: num("budgetMin"),
              budgetMax: num("budgetMax"),
              bedrooms: num("bedrooms"),
              locations: String(f.get("locations") || "").split(",").map((s) => s.trim()).filter(Boolean),
              propertyTypes: String(f.get("propertyTypes") || "").split(",").map((s) => s.trim()).filter(Boolean),
              timeline: f.get("timeline") || null,
              needsLoan: f.get("needsLoan") === "" ? null : f.get("needsLoan") === "yes",
              nextFollowUpAt: f.get("nextFollowUpAt") ? new Date(String(f.get("nextFollowUpAt"))).toISOString() : null,
              doNotContact: f.get("doNotContact") === "on",
              consentCall: f.get("consentCall") === "on",
              consentWhatsapp: f.get("consentWhatsapp") === "on",
              isSpam: f.get("isSpam") === "on",
              ...(agents.length ? { assignedToId: f.get("assignedToId") || null } : {}),
              ...extra,
            });
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
            router.refresh();
          } catch (x) {
            setErr(x instanceof Error ? x.message : String(x));
          }
        }}
      >
        <div className="col-span-2"><label className="label">Name</label><input name="name" defaultValue={lead.name} className="input" /></div>
        <div><label className="label">Phone</label><input name="phone" defaultValue={lead.phone ?? ""} className="input" /></div>
        <div><label className="label">Email</label><input name="email" defaultValue={lead.email ?? ""} className="input" /></div>
        <div>
          <label className="label">Stage</label>
          <select name="stage" defaultValue={lead.stage} className="input">{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
        </div>
        <div>
          <label className="label">Intent</label>
          <select name="intent" defaultValue={lead.intent ?? ""} className="input"><option value="">—</option><option value="buy">Buy</option><option value="rent">Rent</option><option value="sell">Sell</option><option value="invest">Invest</option></select>
        </div>
        <div><label className="label">Min budget</label><input name="budgetMin" type="number" defaultValue={lead.budgetMin ?? ""} className="input" /></div>
        <div><label className="label">Max budget</label><input name="budgetMax" type="number" defaultValue={lead.budgetMax ?? ""} className="input" /></div>
        <div className="col-span-2"><label className="label">Areas (comma separated)</label><input name="locations" defaultValue={lead.locations.join(", ")} className="input" /></div>
        <div><label className="label">Types</label><input name="propertyTypes" defaultValue={lead.propertyTypes.join(", ")} className="input" placeholder="apartment, villa" /></div>
        <div><label className="label">Bedrooms</label><input name="bedrooms" type="number" defaultValue={lead.bedrooms ?? ""} className="input" /></div>
        <div><label className="label">Timeline</label><input name="timeline" defaultValue={lead.timeline ?? ""} className="input" /></div>
        <div>
          <label className="label">Home loan?</label>
          <select name="needsLoan" defaultValue={lead.needsLoan == null ? "" : lead.needsLoan ? "yes" : "no"} className="input"><option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select>
        </div>
        <div className="col-span-2"><label className="label">Next follow-up</label><input name="nextFollowUpAt" type="datetime-local" defaultValue={lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 16) : ""} className="input" /></div>
        {agents.length > 0 && (
          <div className="col-span-2">
            <label className="label">Assigned agent</label>
            <select name="assignedToId" defaultValue={lead.assignedToId ?? ""} className="input"><option value="">Unassigned</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </div>
        )}
        <div className="col-span-2 grid grid-cols-2 gap-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="consentCall" defaultChecked={lead.consentCall} /> OK to call</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="consentWhatsapp" defaultChecked={lead.consentWhatsapp} /> OK to WhatsApp</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="doNotContact" defaultChecked={lead.doNotContact} /> Do not contact</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="isSpam" defaultChecked={lead.isSpam} /> Spam</label>
        </div>
        <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full">{saved ? "Saved ✔" : "Save"}</button></div>
      </form>
    </section>
  );
}

export function ShareProperty({ leadId, properties }: { leadId: string; properties: { id: string; title: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="text-xs text-brand" onClick={() => setOpen(true)}>Send property →</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Send a property on WhatsApp">
        <select className="input" value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">Choose a property…</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <p className="mt-2 text-xs text-muted">A personal tracked link is created so you&apos;ll know when they open it.</p>
        <ErrorText error={err} />
        {result && <p className="mt-2 break-all text-sm">{result}</p>}
        <button
          className="btn-primary mt-3 w-full"
          disabled={!pid}
          onClick={async () => {
            setErr(null);
            try {
              const r = await api<{ url: string; sent: boolean; detail?: string }>(`/api/properties/${pid}/share`, "POST", { leadId });
              setResult(r.sent ? `Sent ✔ ${r.url}` : `Link created (not sent: ${r.detail ?? "WhatsApp not configured"}): ${r.url}`);
              router.refresh();
            } catch (x) {
              setErr(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          Send
        </button>
      </Modal>
    </>
  );
}
