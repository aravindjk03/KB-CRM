import { COMPANY, PRODUCT } from "@/lib/company";

/** PropPulse symbol: a building outline whose skyline is a pulse line. Inherits the text colour. */
export function ProductMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect width="32" height="32" rx="6" fill="#c2410c" />
      <path d="M6 20h4.5l3-10 5 14 3-9 1.5 5H26" stroke="#fff" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
}

/** Product name with the company endorsement underneath. */
export function ProductLockup({ tone = "light", endorsement }: { tone?: "light" | "dark"; endorsement: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <ProductMark className="h-8 w-8 shrink-0" />
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-semibold tracking-tight">{PRODUCT.name}</span>
        <span className={`block text-[11px] ${tone === "dark" ? "text-white/65" : "text-muted"}`}>{endorsement}</span>
      </span>
    </span>
  );
}

/** Company symbol, linked to the company site. */
export function CompanyLink({ label, tone = "light", className = "" }: { label: string; tone?: "light" | "dark"; className?: string }) {
  return (
    <a href={COMPANY.url} target="_blank" rel="noopener" className={`inline-flex items-center gap-2 underline-offset-4 hover:underline ${tone === "dark" ? "text-white/80" : "text-muted hover:text-foreground"} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/kineticbay-mark.png" alt="" width={18} height={18} className="h-[18px] w-[18px]" />
      {label}
    </a>
  );
}
