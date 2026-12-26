"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal, X } from "lucide-react";
import { useT } from "@/i18n/client";

export async function api<T = unknown>(url: string, method = "POST", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { error, issues } = data as { error?: string; issues?: { code: string; message: string }[] };
    // only our own checks carry a sentence written for people; the rest are schema messages
    throw new Error(issues?.find((i) => i.code === "custom")?.message ?? error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

/** A tab strip that scrolls sideways on phones, with the current tab brought into view. */
export function TabStrip({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const on = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && on) nav.scrollLeft = on.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft - 48;
  });
  return <nav ref={ref} aria-label={label} className={`no-scrollbar overflow-x-auto ${className}`}>{children}</nav>;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Button that runs an async action, shows progress/errors, and refreshes server data. */
export function ActionButton({
  action,
  children,
  className = "btn-secondary",
  confirm,
  danger,
  disabled,
  onDone,
}: {
  action: () => Promise<unknown>;
  children: ReactNode;
  className?: string;
  confirm?: string;
  danger?: boolean;
  disabled?: boolean;
  onDone?: (result: unknown) => void;
}) {
  const { t } = useT();
  const router = useRouter();
  const { ask, dialog } = useAsk();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className={className}
        disabled={busy || disabled}
        onClick={async () => {
          if (confirm && !(await ask({ title: confirm, danger }))) return;
          setBusy(true);
          setErr(null);
          try {
            const r = await action();
            onDone?.(r);
            router.refresh();
          } catch (e) {
            setErr(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? t("common.working") : children}
      </button>
      {err && <span role="alert" className="mt-1 max-w-xs text-xs text-red-700 dark:text-red-300">{err}</span>}
      {dialog}
    </span>
  );
}

/** Native dialog: the browser keeps focus inside, makes the page behind inert and closes on Escape. */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { t } = useT();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = root.style.overflow;
    ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>("[data-body] :is(input:not([type=hidden]), select, textarea, button, a)")?.focus();
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      opener?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg border border-border bg-card p-0 text-left text-sm font-normal whitespace-normal text-foreground shadow-[var(--shadow-lg)] backdrop:bg-black/50"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // a file picker inside also fires "cancel"
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card py-2 pr-2 pl-5">
        <h2 id={id} className="text-base font-semibold">{title}</h2>
        <button type="button" className="btn-ghost w-10 shrink-0 px-0" onClick={onClose} aria-label={t("common.close")}><X className="h-4 w-4" aria-hidden /></button>
      </div>
      <div data-body className="p-5">{children}</div>
    </dialog>
  );
}

type AskField = { name: string; label: string; type?: string; initial?: string; required?: boolean; minLength?: number; options?: { value: string; label: string }[] };
type Question = { title: string; body?: string; fields?: AskField[]; ok?: string; dismiss?: string; danger?: boolean };

/** In-app replacement for window.confirm and window.prompt. Resolves to the answers, or null when cancelled. */
export function useAsk() {
  const { t } = useT();
  const [q, setQ] = useState<(Question & { resolve: (v: Record<string, string> | null) => void }) | null>(null);
  const ask = (question: Question) => new Promise<Record<string, string> | null>((resolve) => setQ({ ...question, resolve }));
  const done = (v: Record<string, string> | null) => {
    q?.resolve(v);
    setQ(null);
  };
  const dialog = (
    <Modal open={q !== null} onClose={() => done(null)} title={q?.title ?? ""}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation(); // the dialog may sit inside another form
          done(Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()])));
        }}
      >
        {q?.body && <p className="text-sm text-muted">{q.body}</p>}
        {q?.fields?.map((f) => (
          <label key={f.name} className="block">
            <span className="label">{f.label}</span>
            {f.options ? (
              <select name={f.name} defaultValue={f.initial} className="input">{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            ) : (
              <input name={f.name} type={f.type ?? "text"} defaultValue={f.initial} required={f.required} minLength={f.minLength} className="input" />
            )}
          </label>
        ))}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => done(null)}>{q?.dismiss ?? t("common.cancel")}</button>
          <button className={q?.danger ? "btn-danger" : "btn-primary"}>{q?.ok ?? t("common.continue")}</button>
        </div>
      </form>
    </Modal>
  );
  return { ask, dialog };
}

export type MenuItem = { label: string; onSelect?: () => void; href?: string; disabled?: boolean; danger?: boolean };

/** Secondary actions behind one button. */
export function Menu({ items, label, className = "btn-secondary" }: { items: MenuItem[]; label?: string; className?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const item = (i: MenuItem) => `flex min-h-10 w-full items-center rounded-md px-3 py-2 text-left text-sm hover:bg-background disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60 sm:min-h-9 ${i.danger ? "text-rose-700 dark:text-rose-300" : ""}`;
  return (
    <div className="relative" ref={root}>
      <button ref={button} type="button" className={`${className} w-full`} aria-expanded={open} aria-label={label ? undefined : t("common.moreActions")} onClick={() => setOpen(!open)}>
        {label}<MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-20 mt-1 w-64 rounded-lg border border-border bg-card p-1.5 text-foreground shadow-[var(--shadow-lg)]">
          {items.map((i) => (
            <li key={i.label}>
              {i.href ? <Link href={i.href} className={item(i)} onClick={() => setOpen(false)}>{i.label}</Link> : (
                <button type="button" disabled={i.disabled} className={item(i)} onClick={() => { button.current?.focus(); setOpen(false); i.onSelect?.(); }}>{i.label}</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Date and time in the reader's own time zone. The saved value is filled in after load because the server does not know that zone. */
export function LocalDateTime({ iso, ...rest }: { iso?: string | null } & React.ComponentProps<"input">) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!ref.current || !iso) return;
    const d = new Date(iso);
    ref.current.value = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }, [iso]);
  return <input ref={ref} type="datetime-local" className="input" {...rest} />;
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null;
}

/** "Saved" confirmation next to a save button. */
export function SavedText({ show }: { show: string | null }) {
  return <span role="status" className="ml-3 text-sm text-emerald-700 empty:absolute dark:text-emerald-300">{show}</span>;
}

export function CopyField({ value, label }: { value: string; label?: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div className="flex gap-2">
        <input readOnly aria-label={label ?? t("common.link")} className="input bg-background font-mono text-xs sm:text-xs" value={value} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn-secondary shrink-0"
          onClick={() => {
            navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? t("common.copied") : t("common.copy")}
        </button>
      </div>
    </div>
  );
}

/** Save button behaviour for settings forms: runs the request, says "Saved" or shows the error, refreshes server data. */
export function useSaver() {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async (fn: () => Promise<unknown>, done = t("common.saved")) => {
    setBusy(true);
    setErr(null);
    setSaved(null);
    try {
      await fn();
      setSaved(done);
      setTimeout(() => setSaved(null), 4000);
      router.refresh();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  };
  const status = <><SavedText show={saved} /><ErrorText error={err} /></>;
  return { save, busy, status };
}
