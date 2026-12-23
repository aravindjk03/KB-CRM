import Link from "next/link";
import type { ReactNode } from "react";
import { Star, type LucideIcon } from "lucide-react";
export { StageBadge } from "./stage-badge";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5 !text-brand">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[26px]">{title}</h1>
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
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:px-5">
          {title && (
            <h2 className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
              {Icon && <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={2} aria-hidden />}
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
  // Only money and risk carry colour; everything else is neutral
  const tones = { blue: "text-muted", brand: "text-muted", violet: "text-muted", amber: "text-amber-700 dark:text-amber-300", green: "text-emerald-700 dark:text-emerald-300", red: "text-rose-700 dark:text-rose-300" };
  const inner = (
    <div className={`card group relative h-full overflow-hidden p-4 transition sm:p-5 ${href ? "hover:border-border-strong" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs leading-snug font-medium text-muted">{label}</div>
        {Icon && <Icon className={`h-4 w-4 shrink-0 ${tones[tone]}`} strokeWidth={2} aria-hidden />}
      </div>
      <div className="mt-2 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block rounded-lg">{inner}</Link> : inner;
}

const TONES: Record<string, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  blue: "bg-brand-soft text-brand-strong ring-brand-tint dark:text-brand",
  brand: "bg-brand-soft text-brand-strong ring-brand-tint dark:text-brand",
  sky: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  red: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900",
  purple: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:ring-violet-900",
};

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: keyof typeof TONES | string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${TONES[tone] ?? TONES.gray}`}>{children}</span>;
}

export function ScoreBadge({ score }: { score: number }) {
  const tone = score >= 75 ? "red" : score >= 50 ? "amber" : "gray";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden>
        <span className={`block h-full rounded-full ${score >= 75 ? "bg-brand" : score >= 50 ? "bg-amber-400" : "bg-slate-400"}`} style={{ width: `${score}%` }} />
      </span>
      <Badge tone={tone}>{score}</Badge>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-border-strong bg-background/60 px-6 py-10 text-center text-sm text-pretty text-muted">{children}</div>;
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

/** 1–5 rating shown as icons, read out as "4 out of 5". */
export function Rating({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5`} className="inline-flex items-center gap-0.5 align-[-2px]">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-3.5 w-3.5 ${n <= value ? "fill-amber-500 text-amber-500" : "text-border-strong"}`} aria-hidden />)}
    </span>
  );
}
