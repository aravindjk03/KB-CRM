"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Download, FileSpreadsheet, FileText, ShieldCheck, Trash2, Users } from "lucide-react";
import { api, ErrorText, Modal } from "@/components/client";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

const INTENTS = ["wants_visit", "price_question", "reschedule", "not_interested", "callback_request", "confirm", "other"] as const;

export function WinChance({ prob, factors }: { prob: number | null; factors: { factor: string; effect: number }[] | null }) {
  const { t } = useT();
  if (prob == null) return null;
  const pct = Math.round(prob * 100);
  const tone = pct >= 60 ? "text-emerald-700 dark:text-emerald-300" : pct >= 30 ? "text-amber-700 dark:text-amber-300" : "text-rose-700 dark:text-rose-300";
  return (
    <div className="rounded-md bg-background p-3">
      <div className="flex items-baseline justify-between"><span className="text-xs text-muted">{t("ml.win")}</span><span className={`text-xl font-semibold ${tone}`}>{pct}%</span></div>
      {factors?.length ? (
        <div className="mt-1 text-xs text-muted">
          {t("ml.winWhy")}: {factors.map((f) => `${f.effect > 0 ? "+" : "\u2212"} ${f.factor}`).join(" · ")}
        </div>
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
    <section className="card border-l-4 border-l-amber-500 p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-amber-700 dark:text-amber-300" />{t("ml.dupTitle")}</h2>
      <ul className="space-y-3">
        {items.map((d) => (
          <li key={d.id} className="text-sm">
            <Link href={`/app/leads/${d.other.id}`} className="font-medium text-brand">{d.other.name}</Link> <span className="text-xs text-muted">{d.other.phone ?? ""} · {Math.round(d.score * 100)}%</span>
            <div className="text-xs text-muted">{d.reasons.join(" · ")}</div>
            <div className="mt-2 flex gap-2">
              <button className="btn-primary px-2.5 py-1 text-xs" onClick={async () => { setErr(null); try { await api(`/api/duplicates/${d.id}`, "POST", { action: "merge", keep: d.keepId }); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }}>{t("ml.merge")}</button>
              <button className="btn-ghost px-2.5 py-1 text-xs" onClick={async () => { await api(`/api/duplicates/${d.id}`, "POST", { action: "dismiss" }); router.refresh(); }}>{t("ml.notSame")}</button>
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
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold">{t("ml.messages")}</h2>
      <ul className="space-y-3">
        {state.map((m) => (
          <li key={m.id} className="rounded-md bg-background p-3 text-sm">
            <div className="whitespace-pre-line">{m.body}</div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{new Date(m.at).toLocaleString()} · {m.channel.toLowerCase()}</span>
              <span>· {t("ml.intentLabel")}:</span>
              <select
                className="rounded border border-border bg-card px-1 py-0.5 text-xs text-foreground"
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
              {m.labelled && <span className="text-emerald-700 dark:text-emerald-300"><Check className="h-4 w-4" aria-label="Reviewed" /></span>}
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
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"pdf" | "csv">("pdf");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!isManager) return null;
  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-muted" />{t("privacy.title")}</h2>
      {anonymizedAt ? (
        <p className="text-sm text-muted">{t("privacy.anonymized", { date: new Date(anonymizedAt).toLocaleDateString() })}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => setOpen(true)}><Download className="h-4 w-4" />{t("privacy.export")}</button>
          {isAdmin && (
            <button
              className="btn-ghost text-rose-700 dark:text-rose-300"
              onClick={async () => {
                if (!window.confirm(t("privacy.eraseConfirm"))) return;
                setErr(null);
                try {
                  const r = await api<{ status: string; until?: string }>(`/api/leads/${leadId}/erase`, "POST", { confirm: true });
                  setMsg(r.status === "on_hold" ? t("privacy.onHold", { date: new Date(r.until!).toLocaleDateString() }) : t("privacy.erased"));
                  router.refresh();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              <Trash2 className="h-4 w-4" />{t("privacy.erase")}
            </button>
          )}
        </div>
      )}
      {holdUntil && !anonymizedAt && <p className="mt-2 text-xs text-muted">{t("privacy.onHold", { date: new Date(holdUntil).toLocaleDateString() })}</p>}
      {msg && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{msg}</p>}
      <ErrorText error={err} />
      <Modal open={open} onClose={() => setOpen(false)} title={t("privacy.chooseFormat")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["pdf", FileText, "privacy.pdf"], ["csv", FileSpreadsheet, "privacy.csv"]] as const).map(([f, Icon, label]) => (
            <label key={f} className={`flex cursor-pointer items-center gap-3 rounded-md border p-4 text-sm ${format === f ? "border-brand ring-2 ring-[var(--ring)]" : "border-border"}`}>
              <input type="radio" name="fmt" className="sr-only" checked={format === f} onChange={() => setFormat(f)} />
              <Icon className="h-6 w-6 text-brand" />{t(label)}
            </label>
          ))}
        </div>
        <a className="btn-primary mt-4 w-full" href={`/api/leads/${leadId}/export?format=${format}`} onClick={() => setTimeout(() => setOpen(false), 300)}>
          <Download className="h-4 w-4" />{t("privacy.download")}
        </a>
      </Modal>
    </section>
  );
}
