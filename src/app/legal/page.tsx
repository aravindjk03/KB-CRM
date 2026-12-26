import Link from "next/link";
import { COMPANY, LEGAL_VERSION, PRODUCT } from "@/lib/company";
import { LegalFrame } from "./legal-page";
import { LEGAL_DOCS } from "./content";
import { EFFECTIVE } from "./content/doc";

export const metadata = { title: "Legal", description: `Terms, privacy and licences for ${PRODUCT.name}, a product of ${COMPANY.name}.`, alternates: { canonical: "/legal" } };

export default function LegalIndex() {
  return (
    <LegalFrame>
      <main className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Legal</h1>
        <p className="mt-3 text-sm text-muted">Documents for {PRODUCT.name}, a product of {COMPANY.name}. Version {LEGAL_VERSION}, effective {EFFECTIVE}. The English versions are authoritative.</p>
        <ul className="mt-8 divide-y divide-border border-y border-border">
          {LEGAL_DOCS.map((d) => (
            <li key={d.path} className="py-4">
              <Link href={d.path} className="font-semibold underline-offset-4 hover:underline">{d.title}</Link>
              <p className="mt-1 text-sm text-muted">{d.description}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted">Questions: <a href={`mailto:${COMPANY.email}`} className="font-medium text-brand underline underline-offset-2">{COMPANY.email}</a></p>
      </main>
    </LegalFrame>
  );
}
