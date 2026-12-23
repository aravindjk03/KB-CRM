"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckCircle2, Circle, Download, FileUp, Landmark, Plus, Trash2 } from "lucide-react";
import { api, ErrorText, Modal } from "@/components/client";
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
      <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("deals.new")}</button>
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
              setErr(x instanceof Error ? x.message : String(x));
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
              <option value="">—</option>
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

export function DealList({ deals, currency, canManage }: { deals: DealView[]; currency: string; canManage: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);
  const [pay, setPay] = useState({ label: "", amount: "", dueDate: "" });
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      router.refresh();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    }
  };
  if (!deals.length) return <p className="text-sm text-muted">{t("deals.none")}</p>;
  return (
    <div className="space-y-4">
      <ErrorText error={err} />
      {deals.map((d) => {
        const paid = d.payments.filter((p) => p.paidAt).reduce((s, p) => s + p.amount, 0);
        const closed = d.stage === "closed" || d.stage === "cancelled";
        return (
          <div key={d.id} className="rounded-md border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">{d.title}</div>
              <select
                aria-label={t("deals.stage")}
                className="input w-auto py-1 text-xs"
                value={d.stage}
                disabled={closed && !canManage}
                onChange={(e) => {
                  const stage = e.target.value;
                  const cancelReason = stage === "cancelled" ? window.prompt(t("deals.cancelWhy")) : undefined;
                  if (stage === "cancelled" && !cancelReason) return;
                  void run(() => api(`/api/deals/${d.id}`, "PATCH", { stage, ...(cancelReason ? { cancelReason } : {}) }));
                }}
              >
                {STAGES.map((s) => <option key={s} value={s}>{t(`deals.stage.${s}` as Key)}</option>)}
              </select>
            </div>
            <div className="mt-1 text-xs text-muted">
              {fmt(d.value, currency)} · {t(`deals.kind.${d.kind}` as Key)}
              {d.property && <> · {d.property.title}</>}
              {d.owner && <> · {d.owner.name}</>}
              {d.expectedCloseDate && <> · {t("deals.expectedClose")} {d.expectedCloseDate.slice(0, 10)}</>}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded bg-background" title={`${fmt(paid, currency)} / ${fmt(d.value, currency)}`}>
              <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, d.value ? (paid / d.value) * 100 : 0)}%` }} />
            </div>
            <div className="mt-1 text-xs text-muted">{t("deals.received", { paid: fmt(paid, currency), total: fmt(d.value, currency) })}</div>
            {d.payments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {d.payments.map((p) => {
                  const overdue = !p.paidAt && p.dueDate && new Date(p.dueDate) < new Date();
                  return (
                    <li key={p.id} className="flex items-center gap-2 text-xs">
                      <button
                        className="-m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-brand-soft"
                        aria-label={p.paidAt ? t("deals.markUnpaid") : t("deals.markPaid")}
                        onClick={() => {
                          const reference = p.paidAt ? undefined : (window.prompt(t("deals.refPrompt")) ?? undefined);
                          void run(() => api(`/api/deals/${d.id}/payments/${p.id}`, "PATCH", { paid: !p.paidAt, ...(reference ? { reference } : {}) }));
                        }}
                      >
                        {p.paidAt ? <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" /> : <Circle className={`h-4 w-4 ${overdue ? "text-rose-700 dark:text-rose-300" : "text-muted"}`} />}
                      </button>
                      <span className="flex-1">{p.label}{p.reference && <span className="text-muted"> · {p.reference}</span>}</span>
                      <span className={overdue ? "text-rose-700 dark:text-rose-300" : "text-muted"}>{p.dueDate?.slice(0, 10)}</span>
                      <span className="font-medium">{fmt(p.amount, currency)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!closed && (
              <button className="mt-2 text-xs text-brand" onClick={() => setPayFor(d.id)}>+ {t("deals.addPayment")}</button>
            )}
            {d.commissions.length > 0 && (
              <div className="mt-2 border-t border-border pt-2 text-xs text-muted">
                {t("deals.commission")}: {d.commissions.map((c) => `${c.who} ${c.pct}% = ${fmt(c.amount, currency)} (${t(`comm.status.${c.status}` as Key)})`).join(" · ")}
              </div>
            )}
          </div>
        );
      })}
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
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<(typeof DOC_KINDS)[number]>("kyc");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={t("docs.kind")} className="input w-auto py-1 text-xs" value={kind} onChange={(e) => setKind(e.target.value as (typeof DOC_KINDS)[number])}>
          {DOC_KINDS.map((k) => <option key={k} value={k}>{t(`docs.kind.${k}` as Key)}</option>)}
        </select>
        <button className="btn-ghost px-2 py-1 text-xs" disabled={busy} onClick={() => input.current?.click()}><FileUp className="h-4 w-4" />{busy ? t("docs.uploading") : t("docs.upload")}</button>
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
              setErr(x instanceof Error ? x.message : String(x));
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      <p className="mt-1 text-xs text-muted">{t("docs.hint")}</p>
      <ErrorText error={err} />
      {docs.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <a className="flex items-center gap-1 break-all text-brand" href={`/api/documents/${d.id}`}><Download className="h-3.5 w-3.5 shrink-0" />{d.filename}</a>
                <div className="text-xs text-muted">{t(`docs.kind.${d.kind}` as Key)} · {Math.max(1, Math.round(d.size / 1024))} KB{d.uploadedBy && ` · ${d.uploadedBy}`}</div>
              </div>
              {d.canDelete && (
                <button
                  aria-label={t("common.delete")}
                  onClick={async () => {
                    if (!window.confirm(t("docs.confirmDelete", { name: d.filename }))) return;
                    try {
                      await api(`/api/documents/${d.id}`, "DELETE");
                      router.refresh();
                    } catch (x) {
                      setErr(x instanceof Error ? x.message : String(x));
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-muted hover:text-rose-600" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DealsIcon() {
  return <Landmark className="h-4 w-4" />;
}
