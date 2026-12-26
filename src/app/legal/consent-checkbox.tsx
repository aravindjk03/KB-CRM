"use client";

import { Fragment } from "react";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";

const LINKS: Record<string, { href: string; label: Key }> = {
  terms: { href: "/legal/terms", label: "legal.terms" },
  dpa: { href: "/legal/data-processing", label: "legal.dpaFull" },
  aup: { href: "/legal/acceptable-use", label: "legal.aup" },
  privacy: { href: "/legal/privacy", label: "legal.privacy" },
};

/** The acceptance tick box: never pre-ticked, required, with each document linked inside the sentence. */
export function LegalConsentCheckbox({ text }: { text: "auth.acceptTerms" | "legal.gateUser" }) {
  const { t } = useT();
  return (
    <div className="flex items-start gap-2.5 text-sm">
      <input id="acceptTerms" type="checkbox" name="acceptTerms" required className="mt-0.5 h-4 w-4 shrink-0" />
      <label htmlFor="acceptTerms" className="leading-relaxed">
        {t(text).split(/\{(\w+)\}/).map((part, i) =>
          i % 2 ? (
            <a key={i} href={LINKS[part].href} target="_blank" rel="noopener" className="font-medium text-brand underline underline-offset-2">
              {t(LINKS[part].label)}
              <span className="sr-only"> ({t("legal.newTab")})</span>
            </a>
          ) : (
            <Fragment key={i}>{part}</Fragment>
          ),
        )}
      </label>
    </div>
  );
}
