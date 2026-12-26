"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorText, message, Modal, useAsk } from "@/components/client";
import { LINK } from "@/components/ui";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

const INTENTS = ["wants_visit", "price_question", "reschedule", "not_interested", "callback_request", "confirm", "other"] as const;

export function WinChance({ prob, factors }: { prob: number | null; factors: { factor: string; effect: number }[] | null }) {
  const { t } = useT();
  if (prob == null) return null;
  return (
    <div>
      <div className="flex items-baseline justify-between"><span className="text-muted">{t("ml.win")}</span><span className="font-semibold tabular-nums">{Math.round(prob * 100)}%</span></div>
      {factors?.length ? (
        <ul className="mt-1 text-xs text-muted">
          {factors.map((f) => <li key={f.factor}>{t(f.effect > 0 ? "ml.raises" : "ml.lowers", { factor: f.factor })}</li>)}
        </ul>
      ) : null}
    </div>
  );
}

export function Duplicates({ items }: { items: { id: string; other: { id: string; name: string; phone: string | null }; score: number; reasons: string[]; keepId: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  if (!items.length) return null;
  return (
    <section className="card">
      <div className="flex min-h-11 items-center border-b border-border px-4"><h2 className="text-sm font-semibold">{t("ml.dupTitle")}</h2></div>
      <ul className="divide-y divide-border">
        {items.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="min-w-0">
              <Link href={`/app/leads/${d.other.id}`} className={LINK}>{d.other.name}</Link> {d.other.phone && <span className="text-muted">{d.other.phone}</span>}
              <div className="text-xs text-muted">{t("ml.dupMatch", { n: Math.round(d.score * 100) })}{d.reasons.length > 0 && `: ${d.reasons.join(", ")}`}</div>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={async () => { setErr(null); try { await api(`/api/duplicates/${d.id}`, "POST", { action: "merge", keep: d.keepId }); router.refresh(); } catch (e) { setErr(message(e)); } }}>{t("ml.merge")}</button>
              <button className="btn-ghost" onClick={async () => { await api(`/api/duplicates/${d.id}`, "POST", { action: "dismiss" }); router.refresh(); }}>{t("ml.notSame")}</button>
            </div>
          </li>
        ))}
      </ul>
      <ErrorText error={err} />
    </section>
  );
}

export function Messages({ items }: { items: { id: string; body: string; at: string; channel: string; intent: string | null; score: number | null; labelled: boolean }[] }) {
  const { t } = useT();
  const [state, setState] = useState(items);
  if (!items.length) return null;
  return (
    <section className="card">
      <div className="flex min-h-11 items-center border-b border-border px-4"><h2 className="text-sm font-semibold">{t("ml.messages")}</h2></div>
      <ul className="divide-y divide-border">
        {state.map((m) => (
          <li key={m.id} className="px-4 py-3 text-sm">
            <div className="whitespace-pre-line">{m.body}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{m.at} · {m.channel}</span>
              <label className="flex items-center gap-1.5">
                {t("ml.intentLabel")}
                <select
                  className="min-h-6 rounded border border-border bg-card px-1 text-xs text-foreground"
                  value={m.intent ?? "other"}
                  title={m.score != null && !m.labelled ? `${Math.round(m.score * 100)}%` : ""}
                  onChange={async (e) => {
                    const v = e.target.value;
                    setState((s) => s.map((x) => (x.id === m.id ? { ...x, intent: v, labelled: true } : x)));
                    await api(`/api/messages/${m.id}`, "PATCH", { intentLabel: v }).catch(() => {});
                  }}
                >
                  {INTENTS.map((i) => <option key={i} value={i}>{t(`intentName.${i}` as Key)}</option>)}
                </select>
              </label>
              {m.labelled && <span>{t("ml.reviewed")}</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PrivacyActions({ leadId, isAdmin, isManager, anonymizedAt, holdUntil }: { leadId: string; isAdmin: boolean; isManager: boolean; anonymizedAt: string | null; holdUntil: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"pdf" | "csv">("pdf");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!isManager) return null;
  return (
    <section className="card scroll-mt-28 p-4" id="privacy">
      <h2 className="mb-3 text-sm font-semibold">{t("privacy.title")}</h2>
      {anonymizedAt ? (
        <p className="text-sm text-muted">{t("privacy.anonymized", { date: anonymizedAt })}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => setOpen(true)}>{t("privacy.export")}</button>
          {isAdmin && (
            <button
              className="btn-ghost text-rose-700 dark:text-rose-300"
              onClick={async () => {
                if (!(await ask({ title: t("privacy.erase"), body: t("privacy.eraseConfirm"), ok: t("privacy.erase"), danger: true }))) return;
                setErr(null);
                try {
                  const r = await api<{ status: string; until?: string }>(`/api/leads/${leadId}/erase`, "POST", { confirm: true });
                  setMsg(r.status === "on_hold" ? t("privacy.onHold", { date: new Date(r.until!).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) }) : t("privacy.erased"));
                  router.refresh();
                } catch (e) {
                  setErr(message(e));
                }
              }}
            >
              {t("privacy.erase")}
            </button>
          )}
        </div>
      )}
      {holdUntil && !anonymizedAt && <p className="mt-2 text-xs text-muted">{t("privacy.onHold", { date: holdUntil })}</p>}
      {msg && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{msg}</p>}
      <ErrorText error={err} />
      {dialog}
      <Modal open={open} onClose={() => setOpen(false)} title={t("privacy.chooseFormat")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["pdf", "privacy.pdf"], ["csv", "privacy.csv"]] as const).map(([f, label]) => (
            <label key={f} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm ${format === f ? "border-foreground" : "border-border-strong"}`}>
              <input type="radio" name="fmt" checked={format === f} onChange={() => setFormat(f)} />
              {t(label)}
            </label>
          ))}
        </div>
        <a className="btn-primary mt-4 w-full" href={`/api/leads/${leadId}/export?format=${format}`} onClick={() => setTimeout(() => setOpen(false), 300)}>
          {t("privacy.download")}
        </a>
      </Modal>
    </section>
  );
}
