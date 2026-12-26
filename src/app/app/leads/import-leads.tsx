"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ErrorText, Modal } from "@/components/client";
import { useT } from "@/i18n/client";

// Kept in step with src/lib/lead-import.ts, which enforces them.
const MAX_ROWS = 20_000;
const MAX_BYTES = 8 * 1024 * 1024;

type RowError = { row: number; error: string };
type Background = { id: string; status: "queued" | "running" | "done" | "stopped" | "failed"; total: number; processed: number; created: number; duplicates: number; failed: number; errors: RowError[] };
type Inline = { background: false; created: number; duplicates: number; failed: number; errors: RowError[]; stopped: boolean };
type Shown = { id?: string; status: Background["status"]; total: number; processed: number; created: number; duplicates: number; failed: number; errors: RowError[] };

const active = (s: Shown | null) => s?.status === "queued" || s?.status === "running";

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((x) => x.trim())) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim())) rows.push(cur);
  const [head, ...body] = rows;
  if (!head) return [];
  // empty cells are left out: they mean the same and make the upload smaller
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, "").trim(), (r[i] ?? "").trim()]).filter(([, v]) => v)));
}

export function ImportLeads() {
  const { t } = useT();
  const router = useRouter();
  const linked = useSearchParams().get("import"); // from the "import finished" notification
  const [open, setOpen] = useState(Boolean(linked));
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [allConsented, setAllConsented] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // On opening, pick up an import that is still running (or the one a notification points at)
  useEffect(() => {
    if (!open) return;
    let stale = false;
    api<{ import: Background | null }>(linked ? `/api/leads/import/${encodeURIComponent(linked)}` : "/api/leads/import", "GET")
      .then((r) => { if (!stale && r.import) setShown((s) => s ?? r.import); })
      .catch(() => {}); // nothing to resume: the form is still usable
    return () => { stale = true; };
  }, [open, linked]);

  const watching = open && active(shown) ? shown?.id : undefined;
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(async () => {
      try {
        const r = await api<{ import: Background }>(`/api/leads/import/${watching}`, "GET");
        setShown(r.import);
        if (!active(r.import)) router.refresh();
      } catch {} // a missed poll is retried by the next one
    }, 2000);
    return () => clearInterval(timer);
  }, [watching, router]);

  async function upload(file: File) {
    setErr(null);
    setShown(null);
    setBusy(true);
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) throw new Error(t("imp.empty"));
      if (rows.length > MAX_ROWS || new Blob([JSON.stringify({ rows, allConsented })]).size > MAX_BYTES) throw new Error(t("imp.tooBig", { rows: MAX_ROWS.toLocaleString("en-IN") }));
      const r = await api<Inline | { background: true; import: Background }>("/api/leads/import", "POST", { rows, allConsented });
      if (r.background) setShown(r.import);
      else {
        setShown({ ...r, status: r.stopped ? "stopped" : "done", total: rows.length, processed: rows.length });
        router.refresh();
      }
    } catch (x) {
      // Refused because another import is running: show that one
      const other = await api<{ import: Background | null }>("/api/leads/import", "GET").catch(() => null);
      if (other?.import) setShown(other.import);
      setErr(other?.import ? t("imp.busy") : x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  const running = busy || active(shown);
  const pct = shown?.total ? Math.round((shown.processed / shown.total) * 100) : 0;
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>{t("leads.import")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("leads.import")}>
        <p className="mb-3 text-sm text-muted">{t("leads.importHint")}</p>
        <p className="mb-3 text-sm text-muted">{t("imp.limits", { rows: MAX_ROWS.toLocaleString("en-IN") })}</p>
        <label className="mb-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" disabled={running} checked={allConsented} onChange={(e) => setAllConsented(e.target.checked)} /><span>{t("leads.importConsent")}</span></label>
        <input
          type="file"
          accept=".csv,text/csv"
          className="input"
          aria-label={t("imp.file")}
          disabled={running}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the corrected version of the same file can be chosen again
            if (file) void upload(file);
          }}
        />
        {busy && <p role="status" className="mt-4 text-sm">{t("imp.uploading")}</p>}
        {shown && (
          <div className="mt-4 space-y-3 text-sm">
            {active(shown) ? (
              <>
                <progress className="block h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-border [&::-moz-progress-bar]:bg-foreground [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-foreground" value={shown.processed} max={shown.total} aria-label={t("imp.progress", { done: shown.processed, total: shown.total })} />
                <p>{t("imp.progress", { done: shown.processed.toLocaleString("en-IN"), total: shown.total.toLocaleString("en-IN") })} ({pct}%)</p>
                <p className="text-muted">{t("imp.background")}</p>
              </>
            ) : (
              <p role="status" className="font-medium">{t(`imp.${shown.status as "done" | "stopped" | "failed"}`)}</p>
            )}
            <dl className="grid gap-2 sm:grid-cols-3">
              {([["imp.new", shown.created], ["imp.merged", shown.duplicates], ["imp.skipped", shown.failed]] as const).map(([k, n]) => (
                <div key={k} className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 sm:block sm:p-3"><dt className="text-xs text-muted">{t(k)}</dt><dd className="text-lg font-semibold tabular-nums">{n.toLocaleString("en-IN")}</dd></div>
              ))}
            </dl>
            {shown.errors.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-md border border-border bg-background p-2 text-xs text-muted">
                {shown.errors.map((x) => <li key={x.row}>{t("imp.row", { n: x.row, error: x.error })}</li>)}
              </ul>
            )}
            {shown.id && shown.errors.length > 0 && !active(shown) && <a className="btn-secondary" href={`/api/leads/import/${shown.id}?format=csv`} download>{t("imp.download")}</a>}
          </div>
        )}
        <ErrorText error={err} />
      </Modal>
    </>
  );
}
