import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
export { StageBadge } from "./stage-badge";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = "", icon: Icon }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string; icon?: LucideIcon }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          {title && (
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              {Icon && <Icon className="h-4 w-4 text-muted" strokeWidth={1.8} />}
              {title}
            </h2>
          )}
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, href, icon: Icon, tone = "blue" }: { label: string; value: ReactNode; hint?: string; href?: string; icon?: LucideIcon; tone?: "blue" | "green" | "amber" | "red" | "violet" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    red: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  };
  const inner = (
    <div className="card h-full p-4 transition hover:border-brand/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-muted">{label}</div>
        {Icon && <span className={`rounded-md p-1.5 ${tones[tone]}`}><Icon className="h-4 w-4" strokeWidth={1.8} /></span>}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

const TONES: Record<string, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  blue: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-900",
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
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <span className={`block h-full rounded-full ${score >= 75 ? "bg-rose-500" : score >= 50 ? "bg-amber-500" : "bg-slate-400"}`} style={{ width: `${score}%` }} />
      </span>
      <Badge tone={tone}>{score}</Badge>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-border bg-background/50 p-8 text-center text-sm text-muted">{children}</div>;
}

export const STAGE_TONE: Record<string, string> = {
  NEW: "blue",
  CONTACTED: "gray",
  QUALIFIED: "purple",
  VISIT_SCHEDULED: "amber",
  VISITED: "amber",
  NEGOTIATION: "purple",
  BOOKED: "green",
  CLOSED_WON: "green",
  CLOSED_LOST: "red",
};
