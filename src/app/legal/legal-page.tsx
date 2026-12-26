import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { getT } from "@/i18n/server";
import { ProductLockup } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { LEGAL_VERSION, PRODUCT } from "@/lib/company";
import { clauseAnchor, clauseNumber, EFFECTIVE, type Clause, type LegalDoc } from "./content/doc";

const LINK = "font-medium text-brand underline decoration-1 underline-offset-2 print:text-black";

function Rich({ doc, text }: { doc: LegalDoc; text: string }) {
  const parts = text.split(/(\[\[[\w.-]+\]\]|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/);
  return parts.map((part, i) => {
    const ref = /^\[\[([\w.-]+)\]\]$/.exec(part);
    if (ref) return <a key={i} href={`#${clauseAnchor(ref[1])}`} className={LINK}>{i === 1 && !parts[0] ? "Clause" : "clause"} {clauseNumber(doc, ref[1])}</a>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) return link[2].startsWith("/") ? <Link key={i} href={link[2]} className={LINK}>{link[1]}</Link> : <a key={i} href={link[2]} rel="noopener" className={`${LINK} break-words`}>{link[1]}</a>;
    if (part.startsWith("**")) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** A table on wide screens and in print; labelled cards on phones, so nothing scrolls sideways. */
export function LegalTable({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="mt-3 block w-full text-left text-sm md:table md:border-collapse print:table print:border-collapse">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only md:not-sr-only md:table-header-group print:not-sr-only print:table-header-group">
        <tr>{head.map((h) => <th key={h} scope="col" className="border-b border-border-strong py-2 pr-4 align-bottom font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody className="block space-y-3 md:table-row-group print:table-row-group">
        {rows.map((r, i) => (
          <tr key={i} className="block rounded-md border border-border p-3 md:table-row md:border-0 md:p-0 print:table-row print:break-inside-avoid">
            {r.map((c, j) => (
              <td key={j} className="block py-1 align-top break-words md:table-cell md:border-b md:border-border md:py-2.5 md:pr-4 print:table-cell print:border-b print:border-border print:py-2 print:pr-3">
                <span className="mb-0.5 block text-xs font-medium text-muted md:hidden print:hidden">{head[j]}</span>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClauseBody({ doc, clause }: { doc: LegalDoc; clause: Clause }) {
  if (typeof clause === "string") return <p><Rich doc={doc} text={clause} /></p>;
  return (
    <>
      <p><Rich doc={doc} text={clause.text} /></p>
      {"items" in clause ? (
        <ol className="mt-2 list-[lower-alpha] space-y-1.5 pl-6">{clause.items.map((x, i) => <li key={i} className="pl-1"><Rich doc={doc} text={x} /></li>)}</ol>
      ) : (
        <LegalTable caption={clause.text} head={clause.table.head} rows={clause.table.rows.map((r) => r.map((c, i) => <Rich key={i} doc={doc} text={c} />))} />
      )}
    </>
  );
}

/** Shared frame for every page under /legal: top bar, title, footer. The documents are in English for everyone. */
export async function LegalFrame({ children }: { children: ReactNode }) {
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col bg-background print:bg-white print:text-black">
      <header className="sticky top-0 z-30 border-b border-border bg-card print:static print:border-0">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-4 px-4 py-2 md:px-6">
          <Link href="/" className="rounded-md"><ProductLockup endorsement={t("brand.productOf")} /></Link>
          <Link href="/legal" className="rounded-md py-2 text-sm font-medium underline-offset-4 hover:underline print:hidden">{t("legal.title")}</Link>
        </div>
      </header>
      <div lang="en" className="flex-1">{children}</div>
      <SiteFooter className="print:hidden" />
    </div>
  );
}

/** children: page-specific material shown after the numbered clauses (the package table, for example). */
export function LegalPage({ doc, children }: { doc: LegalDoc; children?: ReactNode }) {
  const contents = doc.sections.map((s, i) => (
    <li key={s.id} className="flex gap-2">
      <span className="w-5 shrink-0 text-right text-muted tabular-nums">{i + 1}</span>
      <a href={`#${s.id}`} lang={s.lang} className="min-w-0 text-muted underline-offset-4 hover:text-foreground hover:underline">{s.title}</a>
    </li>
  ));
  return (
    <LegalFrame>
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 md:px-6 md:py-12 lg:grid-cols-[15rem_minmax(0,1fr)] print:block print:p-0">
        <nav aria-label="Contents" className="hidden lg:block print:hidden">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pb-4 text-[13px] leading-snug">
            <p className="mb-3 font-semibold">Contents</p>
            <ol className="space-y-2">{contents}</ol>
          </div>
        </nav>
        <main className="max-w-3xl min-w-0 print:max-w-none">
          <h1 className="text-3xl font-semibold tracking-tight text-balance">{doc.title}</h1>
          <p className="mt-3 text-sm text-muted print:text-black">{PRODUCT.name}. Version {LEGAL_VERSION}, effective {EFFECTIVE}.</p>
          <section aria-labelledby="summary" className="card mt-6 p-5 print:border-black">
            <h2 id="summary" className="text-base font-semibold">In short</h2>
            <p className="mt-1 text-xs text-muted print:text-black">This summary is here to help you read the document. It is not part of it and is not legally binding.</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">{doc.summary.map((x) => <li key={x}><Rich doc={doc} text={x} /></li>)}</ul>
          </section>
          <details className="card mt-4 text-sm lg:hidden print:hidden">
            <summary className="cursor-pointer px-5 py-3 font-semibold">Contents</summary>
            <ol className="space-y-2 border-t border-border px-5 py-4">{contents}</ol>
          </details>
          <div className="mt-10 space-y-10 text-[15px] leading-relaxed print:text-[10pt]">
            {doc.sections.map((s, i) => (
              <section key={s.id} aria-labelledby={s.id} lang={s.lang}>
                <h2 id={s.id} className="scroll-mt-20 text-xl font-semibold tracking-tight print:break-after-avoid">{i + 1}. {s.title}</h2>
                <div className="mt-4 space-y-4">
                  {s.clauses.map((c, j) => (
                    <div key={j} id={`${s.id}-${j + 1}`} className="scroll-mt-20 sm:grid sm:grid-cols-[3rem_minmax(0,1fr)]">
                      <a href={`#${s.id}-${j + 1}`} aria-label={`Link to clause ${i + 1}.${j + 1}`} className="text-sm leading-[1.7rem] text-muted tabular-nums hover:underline print:text-black">{i + 1}.{j + 1}</a>
                      <div className="min-w-0"><ClauseBody doc={doc} clause={c} /></div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
            {children}
          </div>
        </main>
      </div>
    </LegalFrame>
  );
}

export const legalMetadata = (doc: LegalDoc) => ({ title: doc.title, description: doc.description, alternates: { canonical: doc.path } });
