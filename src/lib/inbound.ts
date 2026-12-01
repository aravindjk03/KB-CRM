import type { Organization } from "@prisma/client";
import { db } from "./db";
import { normalizePhone } from "./phone";
import { getSettings } from "./settings";

const strip = (n: string) => n.replace(/^whatsapp:/, "");

/**
 * Resolves which tenant an inbound call/message belongs to.
 * 1. A tenant that configured this exact number as its own (BYO number).
 * 2. Otherwise it's the shared platform number: route to the tenant that most recently dealt with the sender.
 * 3. Single-tenant (self-hosted) installs: the only organization.
 */
export async function orgForNumber(to: string, from: string): Promise<Organization | null> {
  const target = normalizePhone(strip(to));
  const orgs = await db.organization.findMany();
  const own = orgs.find((o) => {
    const ch = getSettings(o).channels;
    return [ch.twilioPhoneNumber, ch.twilioWhatsappNumber].some((n) => n && normalizePhone(strip(n)) === target);
  });
  if (own) return own;
  const sender = normalizePhone(strip(from));
  if (sender) {
    const lead = await db.lead.findFirst({ where: { phoneNormalized: sender }, orderBy: { updatedAt: "desc" }, include: { organization: true } });
    if (lead) return lead.organization;
  }
  return orgs.length === 1 ? orgs[0] : null;
}
