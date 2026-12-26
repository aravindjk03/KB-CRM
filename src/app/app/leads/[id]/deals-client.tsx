"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { api, ErrorText, message, Modal, useAsk } from "@/components/client";
import { Badge, LINK } from "@/components/ui";
import { date } from "@/components/labels";
import { LOCALE } from "@/i18n";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

export type DealView = {
  id: string;
  title: string;
  kind: string;
  stage: string;
  value: number;
  bookingAmount: number | null;
  expectedCloseDate: string | null;
  property: { id: string; title: string } | null;
  owner: { name: string } | null;
  payments: { id: string; label: string; amount: number; dueDate: string | null; paidAt: string | null; reference: string | null }[];
  commissions: { id: string; pct: number; amount: number; status: string; who: string }[];
};
export type DocView = { id: string; filename: string; kind: string; size: number; createdAt: string; uploadedBy: string | null; canDelete: boolean };

const STAGES = ["negotiation", "token_paid", "agreement", "registration", "closed", "cancelled"] as const;
const fmt = (v: number, currency: string) => new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);

export function NewDeal({ leadId, properties }: { leadId: string; properties: { id: string; title: string; price: number | null }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", kind: "sale", value: "", bookingAmount: "", propertyId: "", expectedCloseDate: "" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <button data-tour="deal-new" className={`${LINK} min-h-8 text-xs`} onClick={() => setOpen(true)}>{t("deals.new")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("deals.newTitle")}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await api("/api/deals", "POST", {
                leadId,
                title: f.title,
                kind: f.kind,
                value: Number(f.value),
                bookingAmount: f.bookingAmount ? Number(f.bookingAmount) : null,
                propertyId: f.propertyId || null,
                expectedCloseDate: f.expectedCloseDate || null,
              });
              setOpen(false);
              router.refresh();
            } catch (x) {
              setErr(message(x));
            }
          }}
        >
          <label className="block">
            <span className="label">{t("deals.property")}</span>
            <select
              className="input"
              value={f.propertyId}
              onChange={(e) => {
                const p = properties.find((x) => x.id === e.target.value);
                setF({ ...f, propertyId: e.target.value, title: f.title || p?.title || "", value: f.value || (p?.price ? String(p.price) : "") });
              }}
            >
              <option value="">{t("common.notSet")}</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">{t("deals.title")}</span><input className="input" required maxLength={160} value={f.title} onChange={set("title")} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">{t("deals.kind")}</span>
              <select className="input" value={f.kind} onChange={set("kind")}>
                {(["sale", "rent", "lease"] as const).map((k) => <option key={k} value={k}>{t(`deals.kind.${k}` as Key)}</option>)}
              </select>
            </label>
            <label className="block"><span className="label">{t("deals.value")}</span><input className="input" required type="number" min={0} value={f.value} onChange={set("value")} /></label>
            <label className="block"><span className="label">{t("deals.booking")}</span><input className="input" type="number" min={0} value={f.bookingAmount} onChange={set("bookingAmount")} /></label>
            <label className="block"><span className="label">{t("deals.expectedClose")}</span><input className="input" type="date" value={f.expectedCloseDate} onChange={set("expectedCloseDate")} /></label>
          </div>
          <ErrorText error={err} />
          <button className="btn-primary w-full">{t("deals.create")}</button>
        </form>
      </Modal>
    </>
  );
}

/** Deal stage with the one question that a cancelled deal needs. Used on the lead page and in the deals table. */
export function DealStage({ id, stage, title, canManage }: { id: string; stage: string; title: string; canManage: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="block">
      <select
        aria-label={`${t("deals.stage")}: ${title}`}
        className="input w-auto py-1! text-sm"
        value={stage}
        disabled={(stage === "closed" || stage === "cancelled") && !canManage}
        onChange={async (e) => {
          const next = e.target.value;
          setErr(null);
          try {
            let cancelReason: string | undefined;
            if (next === "cancelled") {
              const a = await ask({ title: t("deals.cancelTitle"), fields: [{ name: "why", label: t("deals.cancelWhy"), required: true }], ok: t("deals.cancelOk"), dismiss: t("deals.keep"), danger: true });
              if (!a?.why) return;
              cancelReason = a.why;
            }
            await api(`/api/deals/${id}`, "PATCH", { stage: next, ...(cancelReason ? { cancelReason } : {}) });
            router.refresh();
          } catch (x) {
            setErr(message(x));
          }
        }}
      >
        {STAGES.map((s) => <option key={s} value={s}>{t(`deals.stage.${s}` as Key)}</option>)}
      </select>
      <ErrorText error={err} />
      {dialog}
    </span>
  );
}

export function DealList({ deals, currency, canManage }: { deals: DealView[]; currency: string; canManage: boolean }) {
  const { t, lang } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [err, setErr] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);
  const [pay, setPay] = useState({ label: "", amount: "", dueDate: "" });
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      router.refresh();
    } catch (x) {
      setErr(message(x));
    }
  };
  if (!deals.length) return <p className="text-sm text-muted">{t("deals.none")}</p>;
  return (
    <div className="divide-y divide-border">
      <ErrorText error={err} />
      {deals.map((d) => {
        const paid = d.payments.filter((p) => p.paidAt).reduce((s, p) => s + p.amount, 0);
        const closed = d.stage === "closed" || d.stage === "cancelled";
        return (
          <div key={d.id} className="py-4 text-sm first:pt-0 last:pb-0">
            <div className="font-medium">{d.title}</div>
            <div className="mt-0.5 text-xs text-muted">
              {fmt(d.value, currency)} · {t(`deals.kind.${d.kind}` as Key)}
              {d.owner && <> · {d.owner.name}</>}
              {d.expectedCloseDate && <> · {t("deals.expectedClose")} {date(d.expectedCloseDate, LOCALE[lang])}</>}
            </div>
            <div className="mt-2"><DealStage id={d.id} stage={d.stage} title={d.title} canManage={canManage} /></div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-border" aria-hidden>
              <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, d.value ? (paid / d.value) * 100 : 0)}%` }} />
            </div>
            <div className="mt-1 text-xs text-muted">{t("deals.received", { paid: fmt(paid, currency), total: fmt(d.value, currency) })}</div>
            {d.payments.length > 0 && (
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {d.payments.map((p) => {
                  const overdue = !p.paidAt && p.dueDate && new Date(p.dueDate) < new Date();
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block">{p.label}</span>
                        <span className={`block text-xs ${overdue ? "text-rose-700 dark:text-rose-300" : "text-muted"}`}>{p.paidAt ? <>{t("deals.paidState")}{p.reference && ` · ${p.reference}`}</> : p.dueDate ? `${t("deals.due")} ${date(p.dueDate, LOCALE[lang])}` : t("deals.noDue")}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium tabular-nums">{fmt(p.amount, currency)}</span>
                        <button
                          className={`${LINK} min-h-6 text-xs`}
                          onClick={async () => {
                            const a = p.paidAt ? {} : await ask({ title: t("deals.markPaid"), body: `${p.label}: ${fmt(p.amount, currency)}`, fields: [{ name: "reference", label: t("deals.refPrompt") }], ok: t("deals.markPaid") });
                            if (!a) return;
                            const reference = (a as { reference?: string }).reference;
                            await run(() => api(`/api/deals/${d.id}/payments/${p.id}`, "PATCH", { paid: !p.paidAt, ...(reference ? { reference } : {}) }));
                          }}
                        >
                          {p.paidAt ? t("deals.markUnpaid") : t("deals.markPaid")}
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!closed && <button className={`${LINK} mt-2 min-h-8 text-xs`} onClick={() => setPayFor(d.id)}>{t("deals.addPayment")}</button>}
            {d.commissions.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs">
                {d.commissions.map((c) => <li key={c.id} className="flex items-center justify-between gap-2"><span className="text-muted">{t("deals.commission")}: {c.who}, {c.pct}%</span><span className="flex items-center gap-2 tabular-nums">{fmt(c.amount, currency)} <Badge tone={c.status === "pending" ? "amber" : c.status === "void" ? "gray" : "green"}>{t(`comm.status.${c.status}` as Key)}</Badge></span></li>)}
              </ul>
            )}
          </div>
        );
      })}
      {dialog}
      <Modal open={payFor !== null} onClose={() => setPayFor(null)} title={t("deals.addPayment")}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const id = payFor!;
            void run(async () => {
              await api(`/api/deals/${id}/payments`, "POST", { label: pay.label, amount: Number(pay.amount), dueDate: pay.dueDate || null });
              setPayFor(null);
              setPay({ label: "", amount: "", dueDate: "" });
            });
          }}
        >
          <label className="block"><span className="label">{t("deals.payLabel")}</span><input className="input" required maxLength={80} value={pay.label} onChange={(e) => setPay({ ...pay, label: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">{t("deals.amount")}</span><input className="input" required type="number" min={0} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></label>
            <label className="block"><span className="label">{t("deals.due")}</span><input className="input" type="date" value={pay.dueDate} onChange={(e) => setPay({ ...pay, dueDate: e.target.value })} /></label>
          </div>
          <button className="btn-primary w-full">{t("common.save")}</button>
        </form>
      </Modal>
    </div>
  );
}

const DOC_KINDS = ["kyc", "agreement", "receipt", "brochure", "floor_plan", "other"] as const;

export function Documents({ leadId, docs }: { leadId: string; docs: DocView[] }) {
  const { t } = useT();
  const { ask, dialog } = useAsk();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<(typeof DOC_KINDS)[number]>("kyc");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <div className="flex items-center gap-2">
        <select aria-label={t("docs.kind")} className="input min-w-0 flex-1" value={kind} onChange={(e) => setKind(e.target.value as (typeof DOC_KINDS)[number])}>
          {DOC_KINDS.map((k) => <option key={k} value={k}>{t(`docs.kind.${k}` as Key)}</option>)}
        </select>
        <button className="btn-secondary shrink-0" disabled={busy} onClick={() => input.current?.click()}>{busy ? t("docs.uploading") : t("docs.upload")}</button>
        <input
          ref={input}
          type="file"
          className="hidden"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setErr(null);
            if (file.size > 5 * 1024 * 1024) return setErr(t("docs.tooBig"));
            setBusy(true);
            try {
              const buf = new Uint8Array(await file.arrayBuffer());
              let bin = "";
              for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
              await api("/api/documents", "POST", { filename: file.name, data: btoa(bin), kind, leadId });
              router.refresh();
            } catch (x) {
              setErr(message(x));
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      <p className="mt-2 text-xs text-muted">{t("docs.hint")}</p>
      <ErrorText error={err} />
      {dialog}
      {docs.length > 0 && (
        <ul className="mt-3 divide-y divide-border border-t border-border text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex items-start gap-2 py-2">
              <div className="min-w-0 flex-1">
                <a className={`${LINK} break-all`} href={`/api/documents/${d.id}`}>{d.filename}</a>
                <div className="text-xs text-muted">{t(`docs.kind.${d.kind}` as Key)} · {Math.max(1, Math.round(d.size / 1024))} KB{d.uploadedBy && ` · ${d.uploadedBy}`}</div>
              </div>
              {d.canDelete && (
                <button
                  className="btn-ghost -my-1 w-9 shrink-0 px-0"
                  aria-label={`${t("common.delete")}: ${d.filename}`}
                  onClick={async () => {
                    if (!(await ask({ title: t("docs.confirmDelete", { name: d.filename }), ok: t("common.delete"), danger: true }))) return;
                    try {
                      await api(`/api/documents/${d.id}`, "DELETE");
                      router.refresh();
                    } catch (x) {
                      setErr(message(x));
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
