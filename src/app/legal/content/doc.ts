import { COMPANY, LEGAL_VERSION } from "@/lib/company";

/**
 * A legal document as data. Sections and clauses are numbered by position, so cross-references are
 * written by section id and can never point at the wrong number:
 *   [[liability]]    -> "clause 16"       [[liability.2]] -> "clause 16.2"
 *   [text](/path)    -> link              **text**        -> bold
 */
export type Clause = string | { text: string; items: string[] } | { text: string; table: { head: string[]; rows: string[][] } };
export type Section = { id: string; title: string; clauses: Clause[]; lang?: "hi" | "ta" };
export type LegalDoc = { path: string; title: string; description: string; summary: string[]; sections: Section[] };

export const EFFECTIVE = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(LEGAL_VERSION));

export const PLACE = `${COMPANY.city}, ${COMPANY.region}, ${COMPANY.country}`;

/** The contracting party. Registration numbers appear only once the company has set them. */
export const PARTY = `${COMPANY.legalName}, trading as ${COMPANY.name}, having its principal place of business at ${COMPANY.registeredAddress ?? PLACE} (including its proprietor, partners, successors and assigns, as applicable)${COMPANY.cin ? `, CIN ${COMPANY.cin}` : ""}${COMPANY.gstin ? `, GSTIN ${COMPANY.gstin}` : ""}`;

export const GRIEVANCE_CONTACT = COMPANY.grievanceOfficer ? `${COMPANY.grievanceOfficer}, Grievance Officer, ${COMPANY.name}` : `Grievance contact, ${COMPANY.name}`;

export const mail = (address: string) => `[${address}](mailto:${address})`;

export function clauseNumber(doc: LegalDoc, ref: string): string {
  const [id, n] = ref.split(".");
  const s = doc.sections.findIndex((x) => x.id === id);
  if (s < 0 || (n && !doc.sections[s].clauses[Number(n) - 1])) throw new Error(`${doc.path}: no clause for [[${ref}]]`);
  return n ? `${s + 1}.${n}` : `${s + 1}`;
}
export const clauseAnchor = (ref: string) => ref.replace(".", "-");
