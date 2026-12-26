/**
 * Proof that an agency owns the email domains it uses for single sign-on.
 *
 * An unproven domain does nothing: it can't create accounts, link existing ones, route "Sign in with SSO"
 * or switch on SSO enforcement. Ownership is proven by publishing a random token in a DNS TXT record.
 * `verifiedDomain` is unique in the database, so only one workspace can ever hold a proven domain.
 *
 * Domains configured before this check existed got `graceUntil` (30 days) in the migration and count as
 * proven until then, unless another workspace proves the domain first.
 */
import { randomBytes } from "crypto";
import { Resolver } from "node:dns/promises";
import { Prisma, type SsoDomain } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";

/** Anyone can get an address here, so these can never identify a company. */
const PUBLIC_MAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "outlook.in", "hotmail.com", "hotmail.co.uk", "live.com", "live.in", "msn.com",
  "yahoo.com", "yahoo.co.in", "yahoo.in", "yahoo.co.uk", "ymail.com", "rocketmail.com", "aol.com", "icloud.com", "me.com", "mac.com",
  "rediffmail.com", "rediff.com", "proton.me", "protonmail.com", "pm.me", "zohomail.com", "zohomail.in", "gmx.com", "gmx.net", "mail.com",
  "yandex.com", "yandex.ru", "mail.ru", "fastmail.com", "tutanota.com", "tuta.io", "hey.com", "qq.com", "163.com", "126.com",
]);
export const isPublicMailDomain = (domain: string) => PUBLIC_MAIL.has(domain.toLowerCase());

export const txtRecord = (d: Pick<SsoDomain, "domain" | "token">) => ({ name: `_proppulse.${d.domain}`, value: `proppulse-verify=${d.token}` });

/** DNS returns each TXT record as chunks of up to 255 characters; some DNS panels also store the quotes people paste. */
export function hasProof(records: string[][], token: string) {
  return records.some((chunks) => chunks.join("").trim().replace(/^"|"$/g, "") === `proppulse-verify=${token}`);
}

type Lookup = (name: string) => Promise<string[][]>;

const LOOKUP_TIMEOUT_MS = 8000;

/** No record is an empty list; anything else that goes wrong throws. */
async function lookupTxt(name: string): Promise<string[][]> {
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  const timer = setTimeout(() => resolver.cancel(), LOOKUP_TIMEOUT_MS);
  try {
    return await resolver.resolveTxt(name);
  } catch (e) {
    if (["ENOTFOUND", "ENODATA"].includes((e as { code?: string }).code ?? "")) return [];
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const inGrace = (d: Pick<SsoDomain, "graceUntil">) => Boolean(d.graceUntil && d.graceUntil > new Date());
const usable = (d: Pick<SsoDomain, "verifiedDomain" | "graceUntil">) => d.verifiedDomain !== null || inGrace(d);

/** Makes the stored proofs match the configured list. A removed domain gives up its claim but keeps its token, so adding it back is one click. */
export async function syncDomains(organizationId: string, domains: string[], client: Prisma.TransactionClient = db) {
  await client.ssoDomain.createMany({ data: domains.map((domain) => ({ organizationId, domain, token: randomBytes(24).toString("hex") })), skipDuplicates: true });
  await client.ssoDomain.updateMany({ where: { organizationId, domain: { notIn: domains } }, data: { verifiedDomain: null, verifiedAt: null, graceUntil: null } });
}

/** What Settings shows: each configured domain, its state and the record to publish. */
export async function domainStatus(organizationId: string, configured: string[]) {
  const rows = await db.ssoDomain.findMany({ where: { organizationId, domain: { in: configured } }, orderBy: { domain: "asc" } });
  return rows.map((d) => ({
    domain: d.domain,
    status: d.verifiedDomain ? ("verified" as const) : inGrace(d) ? ("grace" as const) : ("pending" as const),
    verifiedAt: d.verifiedAt,
    graceUntil: d.verifiedDomain ? null : d.graceUntil,
    record: txtRecord(d),
  }));
}

/** True when at least one of these domains is proven (or still in its grace period) for this workspace. */
export async function hasUsableDomain(organizationId: string, domains: string[]) {
  const rows = await db.ssoDomain.findMany({ where: { organizationId, domain: { in: domains.map((d) => d.toLowerCase()) } } });
  return rows.some((d) => usable(d) && !isPublicMailDomain(d.domain));
}

/** The one workspace that may speak for this email domain, if any. A proven claim always beats a grace-period one. */
export async function workspaceForDomain(domain: string): Promise<string | null> {
  if (isPublicMailDomain(domain)) return null;
  const rows = await db.ssoDomain.findMany({ where: { domain, OR: [{ verifiedDomain: domain }, { graceUntil: { gt: new Date() } }] } });
  const owner = rows.find((r) => r.verifiedDomain) ?? (rows.length === 1 ? rows[0] : null);
  return owner?.organizationId ?? null;
}

/** Another workspace has already proven one of these domains. */
export async function provenElsewhere(organizationId: string, domains: string[]) {
  return (await db.ssoDomain.count({ where: { verifiedDomain: { in: domains }, organizationId: { not: organizationId } } })) > 0;
}

/** Looks the TXT record up and, if it is there, claims the domain for this workspace. */
export async function verifyDomain(organizationId: string, domain: string, lookup: Lookup = lookupTxt): Promise<{ verified: true } | { verified: false; reason: "not_found" | "dns_error" }> {
  const row = await db.ssoDomain.findUnique({ where: { organizationId_domain: { organizationId, domain } } });
  if (!row) throw new HttpError(404, "Save this domain in the SSO settings first");
  if (row.verifiedDomain) return { verified: true };
  let records: string[][];
  try {
    records = await lookup(txtRecord(row).name);
  } catch (e) {
    console.warn(`[sso] TXT lookup for ${domain} failed: ${e instanceof Error ? e.message : e}`);
    return { verified: false, reason: "dns_error" };
  }
  if (!hasProof(records, row.token)) return { verified: false, reason: "not_found" };
  try {
    await db.$transaction([
      db.ssoDomain.update({ where: { id: row.id }, data: { verifiedDomain: domain, verifiedAt: new Date(), graceUntil: null } }),
      // whoever proves the domain ends everyone else's unproven use of it
      db.ssoDomain.updateMany({ where: { domain, id: { not: row.id } }, data: { graceUntil: null } }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new HttpError(409, "This domain is already verified by another workspace");
    throw e;
  }
  return { verified: true };
}
