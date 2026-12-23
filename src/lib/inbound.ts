import type { Organization } from "@prisma/client";
import { db } from "./db";
import { normalizePhone } from "./phone";
import { getSettings } from "./settings";

const strip = (n: string) => n.replace(/^whatsapp:/, "");

let numberCache: { at: number; map: Map<string, string> } | null = null;

/** number → organizationId for tenants that brought their own Twilio number (cached for 60s). */
async function ownNumbers(): Promise<Map<string, string>> {
  if (numberCache && Date.now() - numberCache.at < 60_000) return numberCache.map;
  const orgs = await db.organization.findMany({ select: { id: true, settings: true } });
  const map = new Map<string, string>();
  for (const o of orgs) {
    const ch = getSettings(o).channels;
    for (const n of [ch.twilioPhoneNumber, ch.twilioWhatsappNumber]) {
      const k = n && normalizePhone(strip(n));
      if (k) map.set(k, o.id);
    }
  }
  numberCache = { at: Date.now(), map };
  return map;
}

export function invalidateNumberCache() {
  numberCache = null;
}

export type InboundRoute = { org: Organization; shared: boolean };

/**
 * Resolves which tenant an inbound call/message belongs to.
 * 1. A tenant that configured this exact number as its own (BYO number).
 * 2. The shared platform number: the tenant that last *messaged or called this person* (the
 *    conversation they are replying to). Never "whichever tenant touched the lead last":
 *    a background rescore in agency B must not hijack a reply meant for agency A.
 * 3. No outbound history: the only tenant that has this person as a lead; if several do, the
 *    one they enquired with most recently.
 * 4. Single-tenant (self-hosted) installs: the only organization.
 */
export async function routeInbound(to: string, from: string): Promise<InboundRoute | null> {
  const target = normalizePhone(strip(to));
  const ownerId = target ? (await ownNumbers()).get(target) : undefined;
  if (ownerId) {
    const org = await db.organization.findUnique({ where: { id: ownerId } });
    if (org) return { org, shared: false };
  }
  const sender = normalizePhone(strip(from));
  if (sender) {
    const [lastMsg, lastCall] = await Promise.all([
      db.message.findFirst({ where: { direction: "OUTBOUND", to: sender }, orderBy: { createdAt: "desc" }, select: { organizationId: true, createdAt: true } }),
      db.call.findFirst({ where: { direction: "OUTBOUND", lead: { phoneNormalized: sender } }, orderBy: { createdAt: "desc" }, select: { organizationId: true, createdAt: true } }),
    ]);
    const conv = [lastMsg, lastCall].filter(Boolean).sort((a, b) => b!.createdAt.getTime() - a!.createdAt.getTime())[0];
    if (conv) {
      const org = await db.organization.findUnique({ where: { id: conv.organizationId } });
      if (org) return { org, shared: true };
    }
    const lead = await db.lead.findFirst({ where: { phoneNormalized: sender, anonymizedAt: null }, orderBy: { createdAt: "desc" }, include: { organization: true } });
    if (lead) return { org: lead.organization, shared: true };
  }
  const only = await db.organization.findMany({ take: 2 });
  return only.length === 1 ? { org: only[0], shared: true } : null;
}

/** @deprecated use routeInbound */
export async function orgForNumber(to: string, from: string): Promise<Organization | null> {
  return (await routeInbound(to, from))?.org ?? null;
}

/** Tenants that send from the shared platform number (no own number configured). */
export async function sharedNumberOrgIds(): Promise<string[]> {
  const own = new Set((await ownNumbers()).values());
  const orgs = await db.organization.findMany({ select: { id: true } });
  return orgs.map((o) => o.id).filter((id) => !own.has(id));
}
