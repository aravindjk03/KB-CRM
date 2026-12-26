"use client";

import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

const OPEN = "bg-foreground/5 text-foreground ring-border-strong/70";
/** Open stages look the same; only the results (booked, won, lost) carry colour. */
const TONE: Record<string, string> = {
  BOOKED: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  CLOSED_WON: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  CLOSED_LOST: "bg-transparent text-muted ring-border-strong/70",
};

export function StageBadge({ stage }: { stage: string }) {
  const { t } = useT();
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[stage] ?? OPEN}`}>
      {t(`stage.${stage}` as Key)}
    </span>
  );
}
