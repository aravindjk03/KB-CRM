import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
export { StageBadge } from "./stage-badge";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5 !text-brand">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm text-pretty text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = "", icon: Icon }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string; icon?: LucideIcon }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
          {title && (
            <h2 className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
              {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"><Icon className="h-4 w-4" strokeWidth={2} /></span>}
              <span className="truncate">{title}</span>
            </h2>
          )}
          {actions}
        </div>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, href, icon: Icon, tone = "blue" }: { label: string; value: ReactNode; hint?: string; href?: string; icon?: LucideIcon; tone?: "blue" | "brand" | "green" | "amber" | "red" | "violet" }) {
  // "blue" is the historical name of the primary tone: it now renders in the brand orange
  const tones = {
    blue: "bg-brand-soft text-brand ring-brand-tint",
    brand: "bg-brand-soft text-brand ring-brand-tint",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
    amber: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
    red: "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900",
    violet: "bg-violet-50 text-violet-700 ring-violet-100 dark:bg-violet-950 dark:text-violet-300 dark:ring-violet-900",
  };
  const inner = (
    <div className={`card group relative h-full overflow-hidden p-4 transition sm:p-5 ${href ? "hover:-translate-y-0.5 hover:border-brand-tint hover:shadow-[var(--shadow-md)]" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs leading-snug font-medium text-muted">{label}</div>
        {Icon && <span className={`shrink-0 rounded-lg p-2 ring-1 ring-inset ${tones[tone]}`}><Icon className="h-4 w-4" strokeWidth={2} /></span>}
      </div>
      <div className="mt-2 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block rounded-xl">{inner}</Link> : inner;
}

const TONES: Record<string, string> = {
  gray: "bg-stone-100 text-stone-700 ring-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:ring-stone-700",
  blue: "bg-brand-soft text-brand-strong ring-brand-tint dark:text-brand",
  brand: "bg-brand-soft text-brand-strong ring-brand-tint dark:text-brand",
  sky: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  red: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900",
  purple: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:ring-violet-900",
};

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: keyof typeof TONES | string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${TONES[tone] ?? TONES.gray}`}>{children}</span>;
}

export function ScoreBadge({ score }: { score: number }) {
  const tone = score >= 75 ? "red" : score >= 50 ? "amber" : "gray";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700" aria-hidden>
        <span className={`block h-full rounded-full ${score >= 75 ? "bg-gradient-to-r from-accent to-rose-500" : score >= 50 ? "bg-amber-400" : "bg-stone-400"}`} style={{ width: `${score}%` }} />
      </span>
      <Badge tone={tone}>{score}</Badge>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-border-strong bg-background/60 px-6 py-10 text-center text-sm text-pretty text-muted">{children}</div>;
}

export const STAGE_TONE: Record<string, string> = {
  NEW: "brand",
  CONTACTED: "gray",
  QUALIFIED: "purple",
  VISIT_SCHEDULED: "sky",
  VISITED: "sky",
  NEGOTIATION: "amber",
  BOOKED: "green",
  CLOSED_WON: "green",
  CLOSED_LOST: "red",
};
