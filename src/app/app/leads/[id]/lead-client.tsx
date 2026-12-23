"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ActionButton, ErrorText, Modal } from "@/components/client";
import { STAGES } from "@/lib/format";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { Bot, CalendarPlus, Mail, MessageCircle, Mic, PhoneCall, Send, Sparkles, Square } from "lucide-react";

type LeadLite = { id: string; name: string; phone: string | null; email: string | null };

export function LeadActions({ lead }: { lead: LeadLite }) {
  const { t } = useT();
  const [composer, setComposer] = useState(false);
  const [visit, setVisit] = useState(false);
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:justify-end [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
      <ActionButton className="btn-primary" action={() => api(`/api/leads/${lead.id}/call`, "POST", { mode: "ai" })} confirm={t("lead.aiCallConfirm")}>
        <Bot className="h-4 w-4" />{t("lead.aiCall")}
      </ActionButton>
      <ActionButton action={() => api(`/api/leads/${lead.id}/call`, "POST", { mode: "bridge" })} confirm={t("lead.clickToCallConfirm")}>
        <PhoneCall className="h-4 w-4" />{t("lead.clickToCall")}
      </ActionButton>
      {lead.phone && (
        <a className="btn-secondary" href={`https://wa.me/${lead.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />{t("lead.whatsappApp")} ↗</a>
      )}
      <button className="btn-secondary" onClick={() => setComposer(true)}><Mail className="h-4 w-4" />{t("lead.message")}</button>
      <button className="btn-secondary" onClick={() => setVisit(true)}><CalendarPlus className="h-4 w-4" />{t("lead.bookVisit")}</button>
      <Composer open={composer} onClose={() => setComposer(false)} lead={lead} />
      <VisitForm open={visit} onClose={() => setVisit(false)} leadId={lead.id} />
    </div>
  );
}

function Composer({ open, onClose, lead }: { open: boolean; onClose: () => void; lead: LeadLite }) {
  const { t } = useT();
  const router = useRouter();
  const [channel, setChannel] = useState<"WHATSAPP" | "SMS" | "EMAIL">("WHATSAPP");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title={t("lead.msgTitle", { name: lead.name })}>
      <div className="space-y-3">
        <div className="flex gap-1">
          {(["WHATSAPP", "SMS", "EMAIL"] as const).map((c) => (
            <button key={c} className={`btn ${channel === c ? "bg-brand text-white dark:text-[#1c1917]" : "btn-ghost"}`} onClick={() => setChannel(c)}>{c === "WHATSAPP" ? "WhatsApp" : c === "SMS" ? "SMS" : "Email"}</button>
          ))}
        </div>
        {channel === "EMAIL" && <input aria-label="Subject" className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("lead.msgPh")} />
        <div className="flex gap-2">
          <input aria-label={t("lead.goalPh")} className="input" placeholder={t("lead.goalPh")} value={goal} onChange={(e) => setGoal(e.target.value)} />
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
            <Sparkles className="h-4 w-4" />{busy === "draft" ? t("lead.drafting") : t("lead.aiDraft")}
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
          <Send className="h-4 w-4" />{busy === "send" ? t("lead.sending") : t("common.send")}
        </button>
      </div>
    </Modal>
  );
}

function VisitForm({ open, onClose, leadId }: { open: boolean; onClose: () => void; leadId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [when, setWhen] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [props, setProps] = useState<{ id: string; title: string }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open && !props.length) api<{ properties: { id: string; title: string }[] }>("/api/properties", "GET").then((r) => setProps(r.properties)).catch(() => {});
  }, [open, props.length]);
  return (
    <Modal open={open} onClose={onClose} title={t("lead.visitTitle")}>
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
        <label className="block"><span className="label">{t("lead.visitWhen")}</span><input type="datetime-local" required className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <label className="block">
          <span className="label">{t("lead.visitProperty")}</span>
          <select className="input" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">{t("lead.visitGeneral")}</option>
            {props.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted">{t("lead.visitHint")}</p>
        <ErrorText error={err} />
        <button className="btn-primary w-full">{t("lead.bookVisit")}</button>
      </form>
    </Modal>
  );
}

type SpeechRec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void };

/** Notes, with voice dictation → AI extracts budget/area/stage/tasks into the CRM. */
export function NoteBox({ leadId }: { leadId: string }) {
  const { t } = useT();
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
        setInfo(`${t("lead.aiUpdated")}${r.tasks.length ? ` (+${r.tasks.length} ${t("lead.tasks").toLowerCase()})` : ""}`);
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
      <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("lead.notePh")} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={listening ? "btn-danger" : "btn-secondary"} onClick={toggleMic}>{listening ? <><Square className="h-3.5 w-3.5" />{t("lead.stop")}</> : <><Mic className="h-4 w-4" />{t("lead.dictate")}</>}</button>
        <button className="btn-secondary" disabled={!text.trim() || busy} onClick={() => save(false)}>{t("lead.saveNote")}</button>
        <button className="btn-primary" disabled={!text.trim() || busy} onClick={() => save(true)} title="AI reads the note and updates budget, areas, stage and creates follow-up tasks">
          <Sparkles className="h-4 w-4" />{busy ? t("common.working") : t("lead.saveAi")}
        </button>
      </div>
      {info && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{info}</p>}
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
  const { t } = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return (
    <section className="card p-5">
      <h2 className="mb-4 text-sm font-semibold">{t("lead.requirements")}</h2>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
          const stage = String(f.get("stage"));
          const extra: Record<string, unknown> = {};
          if (stage !== lead.stage && stage === "CLOSED_LOST") extra.lostReason = window.prompt(t("pipeline.lostWhy")) || "not specified";
          if (stage !== lead.stage && (stage === "CLOSED_WON" || stage === "BOOKED")) {
            const v = window.prompt(`${t("pipeline.dealValue")} (${currency})`, String(lead.budgetMax ?? ""));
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
        <label className="block col-span-2"><span className="label">{t("leads.fName")}</span><input name="name" defaultValue={lead.name} className="input" /></label>
        <label className="block"><span className="label">{t("leads.fPhone")}</span><input name="phone" defaultValue={lead.phone ?? ""} className="input" /></label>
        <label className="block"><span className="label">{t("leads.fEmail")}</span><input name="email" defaultValue={lead.email ?? ""} className="input" /></label>
        <label className="block">
          <span className="label">{t("leads.colStage")}</span>
          <select name="stage" defaultValue={lead.stage} className="input">{STAGES.map((s) => <option key={s} value={s}>{t(`stage.${s}` as Key)}</option>)}</select>
        </label>
        <label className="block">
          <span className="label">{t("leads.fIntent")}</span>
          <select name="intent" defaultValue={lead.intent ?? ""} className="input"><option value="">—</option>{(["buy", "rent", "sell", "invest"] as const).map((i) => <option key={i} value={i}>{t(`intent.${i}`)}</option>)}</select>
        </label>
        <label className="block"><span className="label">{t("leads.fBudgetMin")}</span><input name="budgetMin" type="number" defaultValue={lead.budgetMin ?? ""} className="input" /></label>
        <label className="block"><span className="label">{t("leads.fBudgetMax")}</span><input name="budgetMax" type="number" defaultValue={lead.budgetMax ?? ""} className="input" /></label>
        <label className="block col-span-2"><span className="label">{t("leads.fAreas")}</span><input name="locations" defaultValue={lead.locations.join(", ")} className="input" /></label>
        <label className="block"><span className="label">{t("leads.fTypes")}</span><input name="propertyTypes" defaultValue={lead.propertyTypes.join(", ")} className="input" placeholder="apartment, villa" /></label>
        <label className="block"><span className="label">{t("leads.fBedrooms")}</span><input name="bedrooms" type="number" defaultValue={lead.bedrooms ?? ""} className="input" /></label>
        <label className="block"><span className="label">{t("leads.fTimeline")}</span><input name="timeline" defaultValue={lead.timeline ?? ""} className="input" /></label>
        <label className="block">
          <span className="label">{t("leads.fLoan")}</span>
          <select name="needsLoan" defaultValue={lead.needsLoan == null ? "" : lead.needsLoan ? "yes" : "no"} className="input"><option value="">{t("common.unknown")}</option><option value="yes">{t("common.yes")}</option><option value="no">{t("common.no")}</option></select>
        </label>
        <label className="block col-span-2"><span className="label">{t("leads.fFollowUp")}</span><input name="nextFollowUpAt" type="datetime-local" defaultValue={lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 16) : ""} className="input" /></label>
        {agents.length > 0 && (
          <label className="block col-span-2">
            <span className="label">{t("leads.fAgent")}</span>
            <select name="assignedToId" defaultValue={lead.assignedToId ?? ""} className="input"><option value="">{t("common.unassigned")}</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </label>
        )}
        <div className="col-span-2 grid grid-cols-2 gap-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="consentCall" defaultChecked={lead.consentCall} /> {t("leads.okCall")}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="consentWhatsapp" defaultChecked={lead.consentWhatsapp} /> {t("leads.okWhatsapp")}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="doNotContact" defaultChecked={lead.doNotContact} /> {t("leads.dnc")}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="isSpam" defaultChecked={lead.isSpam} /> {t("leads.spam")}</label>
        </div>
        <div className="col-span-2"><ErrorText error={err} /><button className="btn-primary w-full">{saved ? t("common.saved") : t("common.save")}</button></div>
      </form>
    </section>
  );
}

export function ShareProperty({ leadId, properties }: { leadId: string; properties: { id: string; title: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="text-xs font-medium text-brand" onClick={() => setOpen(true)}>{t("lead.sendProperty")} →</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("lead.shareTitle")}>
        <select aria-label={t("deals.property")} className="input" value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">{t("lead.shareChoose")}</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <p className="mt-2 text-xs text-muted">{t("lead.shareHint")}</p>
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
          {t("common.send")}
        </button>
      </Modal>
    </>
  );
}
