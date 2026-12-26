import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Star } from "lucide-react";
import { TabStrip } from "./client";
export { StageBadge } from "./stage-badge";

/** Text links: underlined, never copper (copper is kept for the main button and the current place). */
export const LINK = "font-medium text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground";
/** Dense data tables. The header sticks under the application bar on desktop, where the table never scrolls sideways. */
export const TABLE = "w-full text-sm [&_tbody]:divide-y [&_tbody]:divide-border [&_td]:px-3 [&_td]:py-2 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-border [&_th]:bg-card [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted [&_th:first-child]:pl-4 [&_th:last-child]:pr-4";
export const STICKY = "xl:[&_th]:sticky xl:[&_th]:top-[101px] xl:[&_th]:z-10";
export const NUM = "text-right! tabular-nums";

export function PageHeader({ title, subtitle, actions, eyebrow, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && <BackLink {...back} />}
        {eyebrow && <div className="mb-1 text-xs font-medium text-muted">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-pretty text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="-ml-1 mb-1 inline-flex min-h-6 items-center gap-0.5 text-xs font-medium text-muted hover:text-foreground"><ChevronLeft className="h-4 w-4" aria-hidden />{label}</Link>;
}

/** `flush` lets tables and row lists run to the card's edge. */
export function Card({ title, count, actions, children, className = "", flush }: { title?: string; count?: number; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-1.5">
          {title && <h2 className="min-w-0 text-sm font-semibold">{title}{count !== undefined && <span className="ml-2 font-sans font-normal text-muted tabular-nums">{count}</span>}</h2>}
          {actions}
        </div>
      )}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export type Figure = { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "red" | "green" };

/** One row of headline numbers. Red only for overdue money or work, green only for money received. */
export function Figures({ items, className = "" }: { items: Figure[]; className?: string }) {
  const tones = { red: "text-rose-700 dark:text-rose-300", green: "text-emerald-700 dark:text-emerald-300" };
  return (
    <dl className={`card grid grid-cols-2 overflow-hidden ${items.length > 4 ? "sm:grid-cols-3 lg:grid-cols-5" : "lg:grid-cols-4"} ${className}`}>
      {items.map((f) => (
        <div key={f.label} className={`relative -mt-px -ml-px border-t border-l border-border px-4 py-3 ${f.href ? "hover:bg-background" : ""}`}>
          <dt className="text-xs text-muted">{f.href ? <Link href={f.href} className="after:absolute after:inset-0">{f.label}</Link> : f.label}</dt>
          <dd className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${f.tone ? tones[f.tone] : ""}`}>{f.value}</dd>
          {f.hint && <dd className="mt-0.5 text-xs text-muted">{f.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

const RESULT: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  amber: "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  red: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900",
};

/** Neutral unless the value is a result: green (done, received), amber (waiting), red (failed, overdue). */
export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "green" | "amber" | "red" }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${RESULT[tone] ?? "bg-foreground/5 text-foreground ring-border-strong/70"}`}>{children}</span>;
}

/** Lead score out of 100: a number with a neutral bar, darker for the leads worth calling first. */
export function ScoreBadge({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1 w-10 overflow-hidden rounded-full bg-border" aria-hidden>
        <span className={`block h-full ${score >= 75 ? "bg-foreground" : "bg-muted/60"}`} style={{ width: `${score}%` }} />
      </span>
      <span className={`w-7 text-right tabular-nums ${score >= 75 ? "font-semibold" : "text-muted"}`}>{score}</span>
    </span>
  );
}

/** Empty state: what this is, and what to do next. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-pretty text-muted">
      <div className="max-w-md">{children}</div>
      {action}
    </div>
  );
}

/** Horizontal bars for one measure: one neutral hue, value written at the end of the row. */
export function Bars({ rows }: { rows: { key: string; label: ReactNode; value: number; text?: ReactNode; href?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-0.5">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="w-28 shrink-0 text-muted sm:w-44">{r.label}</span>
            <span className="h-3 flex-1" aria-hidden><span className="block h-full min-w-px rounded-r-xs bg-muted/70" style={{ width: `${(r.value / max) * 100}%` }} /></span>
            <span className="min-w-8 shrink-0 text-right tabular-nums">{r.text ?? r.value}</span>
          </>
        );
        const cls = "flex min-h-7 items-center gap-3 text-sm";
        return <li key={r.key}>{r.href ? <Link href={r.href} className={`${cls} rounded-sm hover:bg-background`}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
      })}
    </ul>
  );
}

/** Section list for screens with several parts: a column on desktop, a scrolling row on phones. */
export function SectionNav({ label, items, current }: { label: string; items: { id: string; label: string }[]; current: string }) {
  return (
    <TabStrip label={label} className="-mx-4 border-b border-border px-4 md:mx-0 md:px-0 lg:sticky lg:top-32 lg:self-start lg:overflow-visible lg:border-b-0">
      <ul className="flex gap-1 lg:flex-col lg:gap-0.5">
        {items.map((i) => {
          const on = i.id === current;
          return (
            <li key={i.id} className="shrink-0">
              <Link href={`?tab=${i.id}`} aria-current={on ? "page" : undefined} className={`flex min-h-10 items-center border-b-2 px-3 text-sm lg:min-h-9 lg:rounded-r-md lg:border-b-0 lg:border-l-2 ${on ? "border-brand font-semibold text-foreground lg:bg-card" : "border-transparent text-muted hover:text-foreground"}`}>{i.label}</Link>
            </li>
          );
        })}
      </ul>
    </TabStrip>
  );
}

/** 1 to 5 rating shown as stars, read out as "4/5". */
export function Rating({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value}/5`} className="inline-flex items-center gap-0.5 align-[-2px]">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-3.5 w-3.5 ${n <= value ? "fill-foreground text-foreground" : "text-border-strong"}`} aria-hidden />)}
    </span>
  );
}
