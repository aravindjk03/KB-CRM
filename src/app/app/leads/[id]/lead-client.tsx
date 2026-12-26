"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ErrorText, LocalDateTime, Menu, message, Modal, SavedText, useAsk } from "@/components/client";
import { LINK } from "@/components/ui";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { CalendarPlus, MessageCircle, Mic, Phone, Square } from "lucide-react";

type LeadLite = { id: string; name: string; phone: string | null; canCall: boolean; canWhatsapp: boolean; canExport: boolean };

export function LeadActions({ lead }: { lead: LeadLite }) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [composer, setComposer] = useState(false);
  const [visit, setVisit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function call(mode: "ai" | "bridge") {
    if (!(await ask({ title: mode === "ai" ? t("lead.aiCall") : t("lead.call"), body: t(mode === "ai" ? "lead.aiCallConfirm" : "lead.clickToCallConfirm"), ok: t("lead.startCall") }))) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/leads/${lead.id}/call`, "POST", { mode });
      router.refresh();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  const phoneReady = Boolean(lead.phone);
  return (
    <div className="xl:text-right" data-tour="lead-actions">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:justify-end">
        <button className="btn-primary" disabled={busy || !phoneReady || !lead.canCall} onClick={() => call("bridge")}><Phone className="h-4 w-4" aria-hidden />{busy ? t("common.working") : t("lead.call")}</button>
        {phoneReady && lead.canWhatsapp ? (
          <a className="btn-secondary" href={`https://wa.me/${lead.phone!.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" aria-hidden />{t("lead.whatsappApp")}</a>
        ) : (
          <button className="btn-secondary" disabled><MessageCircle className="h-4 w-4" aria-hidden />{t("lead.whatsappApp")}</button>
        )}
        <button data-tour="lead-visit" className="btn-secondary" onClick={() => setVisit(true)}><CalendarPlus className="h-4 w-4" aria-hidden />{t("lead.bookVisit")}</button>
        <Menu
          label={t("nav.more")}
          items={[
            { label: t("lead.sendMessage"), onSelect: () => setComposer(true) },
            { label: t("lead.aiCall"), onSelect: () => void call("ai"), disabled: !phoneReady || !lead.canCall },
            ...(lead.canExport ? [{ label: t("privacy.export"), href: "#privacy" }] : []),
          ]}
        />
      </div>
      <ErrorText error={err} />
      {dialog}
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
  async function run(kind: "draft" | "send", fn: () => Promise<void>) {
    setBusy(kind);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={t("lead.msgTitle", { name: lead.name })}>
      <div className="space-y-3">
        <fieldset>
          <legend className="label">{t("lead.channel")}</legend>
          <div className="inline-flex rounded-md border border-border-strong p-0.5">
            {(["WHATSAPP", "SMS", "EMAIL"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={channel === c} className={`min-h-9 rounded px-3 text-sm ${channel === c ? "bg-foreground font-medium text-background" : "text-muted hover:text-foreground"}`} onClick={() => setChannel(c)}>{c === "WHATSAPP" ? "WhatsApp" : c === "SMS" ? "SMS" : t("leads.fEmail")}</button>
            ))}
          </div>
        </fieldset>
        {channel === "EMAIL" && <label className="block"><span className="label">{t("lead.subject")}</span><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>}
        <textarea aria-label={t("lead.message")} className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("lead.msgPh")} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <input aria-label={t("lead.goalPh")} className="input" placeholder={t("lead.goalPh")} value={goal} onChange={(e) => setGoal(e.target.value)} />
          <button
            className="btn-secondary shrink-0"
            disabled={busy !== null}
            onClick={() => run("draft", async () => setText((await api<{ text: string }>(`/api/leads/${lead.id}/draft`, "POST", { channel, goal: goal || undefined })).text))}
          >
            {busy === "draft" ? t("lead.drafting") : t("lead.aiDraft")}
          </button>
        </div>
        <ErrorText error={err} />
        <button
          className="btn-primary w-full"
          disabled={!text.trim() || busy !== null}
          onClick={() => run("send", async () => {
            await api(`/api/leads/${lead.id}/message`, "POST", { channel, body: text, subject: subject || undefined });
            setText("");
            onClose();
            router.refresh();
          })}
        >
          {busy === "send" ? t("lead.sending") : t("common.send")}
        </button>
      </div>
    </Modal>
  );
}

function VisitForm({ open, onClose, leadId }: { open: boolean; onClose: () => void; leadId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [propertyId, setPropertyId] = useState("");
  const [props, setProps] = useState<{ id: string; title: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open && !props.length) api<{ properties: { id: string; title: string }[] }>("/api/properties", "GET").then((r) => setProps(r.properties)).catch(() => {});
  }, [open, props.length]);
  return (
    <Modal open={open} onClose={onClose} title={t("lead.visitTitle")}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const when = String(new FormData(e.currentTarget).get("when"));
          setBusy(true);
          setErr(null);
          try {
            await api(`/api/leads/${leadId}/visits`, "POST", { scheduledAt: new Date(when).toISOString(), propertyId: propertyId || null });
            onClose();
            router.refresh();
          } catch (x) {
            setErr(message(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block"><span className="label">{t("lead.visitWhen")}</span><LocalDateTime name="when" required /></label>
        <label className="block">
          <span className="label">{t("lead.visitProperty")}</span>
          <select className="input" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">{t("lead.visitGeneral")}</option>
            {props.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted">{t("lead.visitHint")}</p>
        <ErrorText error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? t("common.working") : t("lead.bookVisit")}</button>
      </form>
    </Modal>
  );
}

type SpeechRec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void };

const OUTCOMES = ["interested", "callback", "no_answer", "not_interested", "wrong_number"] as const;

/** One box for the two things agents write down: a note, or the result of a call with the next follow-up. */
export function NoteBox({ leadId, stage, aiReady }: { leadId: string; stage: string; aiReady: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [mode, setMode] = useState<"note" | "call">("note");
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const rec = useRef<SpeechRec | null>(null);

  function toggleMic() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return setErr(t("lead.noDictation"));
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

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setErr(null);
    setInfo(null);
    try {
      setInfo(await fn());
      setText("");
      router.refresh();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  const saveNote = () => run(async () => {
    await api(`/api/leads/${leadId}/notes`, "POST", { text });
    return t("common.saved");
  });
  const saveAi = () => run(async () => {
    const r = await api<{ tasks: unknown[] }>(`/api/leads/${leadId}/voice-note`, "POST", { text });
    return t("lead.aiUpdated") + (r.tasks.length ? ` ${t("lead.aiTasks", { n: r.tasks.length })}` : "");
  });
  const saveCall = (form: HTMLFormElement) => run(async () => {
    const f = new FormData(form);
    const outcome = String(f.get("outcome")) as (typeof OUTCOMES)[number];
    const next = String(f.get("next") || "");
    await api(`/api/leads/${leadId}/notes`, "POST", { text: `${t("logCall.entry", { outcome: t(`logCall.${outcome}`) })}${text.trim() ? `\n${text.trim()}` : ""}` });
    const reached = outcome !== "no_answer" && outcome !== "wrong_number";
    const patch = { ...(next ? { nextFollowUpAt: new Date(next).toISOString() } : {}), ...(reached && stage === "NEW" ? { stage: "CONTACTED" } : {}) };
    if (Object.keys(patch).length) await api(`/api/leads/${leadId}`, "PATCH", patch);
    form.reset();
    return t("logCall.saved");
  });

  const mic = (
    <button type="button" className={listening ? "btn-danger" : "btn-secondary"} onClick={toggleMic}>{listening ? <><Square className="h-3.5 w-3.5" aria-hidden />{t("lead.stop")}</> : <><Mic className="h-4 w-4" aria-hidden />{t("lead.dictate")}</>}</button>
  );
  return (
    <section className="card" data-tour="lead-log">
      <div className="flex border-b border-border px-1">
        {(["note", "call"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={`-mb-px min-h-11 border-b-2 px-3 text-sm ${mode === m ? "border-brand font-semibold" : "border-transparent text-muted hover:text-foreground"}`} onClick={() => setMode(m)}>{m === "note" ? t("logCall.note") : t("logCall.title")}</button>
        ))}
      </div>
      <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (mode === "call") void saveCall(e.currentTarget); else if (text.trim()) void saveNote(); }}>
        {mode === "call" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="label">{t("logCall.result")}</span><select name="outcome" className="input">{OUTCOMES.map((o) => <option key={o} value={o}>{t(`logCall.${o}`)}</option>)}</select></label>
            <label className="block"><span className="label">{t("logCall.next")}</span><LocalDateTime name="next" /></label>
          </div>
        )}
        <textarea aria-label={t("common.notes")} className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "call" ? t("logCall.ph") : t("lead.notePh")} />
        <div className="flex flex-wrap items-center gap-2">
          {mode === "call" ? <button className="btn-primary" disabled={busy}>{busy ? t("common.working") : t("logCall.save")}</button> : <button className="btn-primary" disabled={!text.trim() || busy}>{busy ? t("common.working") : t("lead.saveNote")}</button>}
          {mic}
          {mode === "note" && aiReady && <button type="button" className="btn-secondary" disabled={!text.trim() || busy} onClick={saveAi} title={t("lead.saveAiHint")}>{t("lead.saveAi")}</button>}
          <SavedText show={info} />
        </div>
        <ErrorText error={err} />
      </form>
    </section>
  );
}

type FullLead = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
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
  updatedAt: string;
};

const TIMELINES: [string, Key][] = [["immediate", "pub.whenNow"], ["1-3 months", "pub.when13"], ["3-6 months", "pub.when36"], ["exploring", "pub.whenExploring"]];

export function LeadEditor({ lead, agents }: { lead: FullLead; agents: { id: string; name: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const text = (name: keyof FullLead, key: Key, value: string | number | null, props: React.ComponentProps<"input"> = {}) => (
    <label className="block"><span className="label">{t(key)}</span><input name={name} defaultValue={value ?? ""} className="input" {...props} /></label>
  );
  const check = (name: "consentCall" | "consentWhatsapp" | "doNotContact" | "isSpam", key: Key) => (
    <label className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={lead[name]} /> {t(key)}</label>
  );
  return (
    <section className="card" id="details">
      <div className="flex min-h-11 items-center border-b border-border px-4 py-1.5"><h2 className="text-sm font-semibold">{t("lead.requirements")}</h2></div>
      {/* a new key after every change on the server, so the form never saves older values back */}
      <form
        key={lead.updatedAt}
        className="grid grid-cols-2 gap-x-3 gap-y-4 p-4 sm:grid-cols-6 *:col-span-1 sm:*:col-span-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
          const list = (k: string) => String(f.get(k) || "").split(",").map((s) => s.trim()).filter(Boolean);
          setErr(null);
          try {
            await api(`/api/leads/${lead.id}`, "PATCH", {
              name: f.get("name"),
              phone: f.get("phone") || null,
              email: f.get("email") || null,
              intent: f.get("intent") || null,
              budgetMin: num("budgetMin"),
              budgetMax: num("budgetMax"),
              bedrooms: num("bedrooms"),
              locations: list("locations"),
              propertyTypes: list("propertyTypes"),
              timeline: f.get("timeline") || null,
              needsLoan: f.get("needsLoan") === "" ? null : f.get("needsLoan") === "yes",
              nextFollowUpAt: f.get("nextFollowUpAt") ? new Date(String(f.get("nextFollowUpAt"))).toISOString() : null,
              doNotContact: f.get("doNotContact") === "on",
              consentCall: f.get("consentCall") === "on",
              consentWhatsapp: f.get("consentWhatsapp") === "on",
              isSpam: f.get("isSpam") === "on",
              ...(agents.length ? { assignedToId: f.get("assignedToId") || null } : {}),
            });
            setSaved(t("common.saved"));
            setTimeout(() => setSaved(null), 2500);
            router.refresh();
          } catch (x) {
            setErr(message(x));
          }
        }}
      >
        <div className="col-span-2! sm:col-span-2!">{text("name", "leads.fName", lead.name, { required: true })}</div>
        {text("phone", "leads.fPhone", lead.phone, { type: "tel" })}
        {text("email", "leads.fEmail", lead.email, { type: "email" })}
        <label className="block">
          <span className="label">{t("leads.fIntent")}</span>
          <select name="intent" defaultValue={lead.intent ?? ""} className="input"><option value="">{t("common.notSet")}</option>{(["buy", "rent", "sell", "invest"] as const).map((i) => <option key={i} value={i}>{t(`intent.${i}`)}</option>)}</select>
        </label>
        {text("budgetMin", "leads.fBudgetMin", lead.budgetMin, { type: "number", min: 0 })}
        {text("budgetMax", "leads.fBudgetMax", lead.budgetMax, { type: "number", min: 0 })}
        {text("bedrooms", "leads.fBedrooms", lead.bedrooms, { type: "number", min: 0 })}
        <div className="col-span-2! sm:col-span-4!">{text("locations", "leads.fAreas", lead.locations.join(", "))}</div>
        {text("propertyTypes", "leads.fTypes", lead.propertyTypes.join(", "), { placeholder: t("leads.typesPh") })}
        <label className="block">
          <span className="label">{t("leads.fTimeline")}</span>
          <select name="timeline" defaultValue={lead.timeline ?? ""} className="input">
            <option value="">{t("common.notSet")}</option>
            {TIMELINES.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
            {lead.timeline && !TIMELINES.some(([v]) => v === lead.timeline) && <option value={lead.timeline}>{lead.timeline}</option>}
          </select>
        </label>
        <label className="block">
          <span className="label">{t("leads.fLoan")}</span>
          <select name="needsLoan" defaultValue={lead.needsLoan == null ? "" : lead.needsLoan ? "yes" : "no"} className="input"><option value="">{t("common.unknown")}</option><option value="yes">{t("common.yes")}</option><option value="no">{t("common.no")}</option></select>
        </label>
        <label className="block"><span className="label">{t("leads.fFollowUp")}</span><LocalDateTime name="nextFollowUpAt" iso={lead.nextFollowUpAt} /></label>
        {agents.length > 0 && (
          <label className="block">
            <span className="label">{t("leads.fAgent")}</span>
            <select name="assignedToId" defaultValue={lead.assignedToId ?? ""} className="input"><option value="">{t("common.unassigned")}</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </label>
        )}
        <fieldset className="col-span-full! border-t border-border pt-3">
          <legend className="sr-only">{t("lead.contactPrefs")}</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">{check("consentCall", "leads.okCall")}{check("consentWhatsapp", "leads.okWhatsapp")}{check("doNotContact", "leads.dnc")}{check("isSpam", "leads.spam")}</div>
        </fieldset>
        <div className="col-span-full!"><button className="btn-primary">{t("lead.saveDetails")}</button><SavedText show={saved} /><ErrorText error={err} /></div>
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
      <button className={`${LINK} min-h-8 text-xs`} onClick={() => setOpen(true)}>{t("lead.sendProperty")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("lead.shareTitle")}>
        <label className="block">
          <span className="label">{t("deals.property")}</span>
          <select className="input" value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">{t("lead.shareChoose")}</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        <p className="mt-2 text-xs text-muted">{t("lead.shareHint")}</p>
        <ErrorText error={err} />
        {result && <p role="status" className="mt-2 text-sm wrap-anywhere">{result}</p>}
        <button
          className="btn-primary mt-4 w-full"
          disabled={!pid}
          onClick={async () => {
            setErr(null);
            try {
              const r = await api<{ url: string; sent: boolean; detail?: string }>(`/api/properties/${pid}/share`, "POST", { leadId });
              setResult(r.sent ? t("lead.shareSent", { url: r.url }) : t("lead.shareNotSent", { why: r.detail ?? "WhatsApp", url: r.url }));
              router.refresh();
            } catch (x) {
              setErr(message(x));
            }
          }}
        >
          {t("common.send")}
        </button>
      </Modal>
    </>
  );
}
