"use client";

import { Menu } from "lucide-react";

/** Small-screen menu. Works without JavaScript; the script only closes it after a choice or on Escape. */
export function MarketingMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details
      className="relative xl:hidden"
      onClick={(e) => { if ((e.target as HTMLElement).closest("a")) e.currentTarget.open = false; }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary aria-label={label} className="btn cursor-pointer list-none px-2.5 text-white [&::-webkit-details-marker]:hidden"><Menu className="h-5 w-5" aria-hidden /></summary>
      <nav aria-label={label} className="absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-white/15 bg-navy p-2 text-sm shadow-[var(--shadow-lg)]">{children}</nav>
    </details>
  );
}
