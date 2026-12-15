import type { Organization } from "@prisma/client";
import { db } from "./db";
import { appUrl, getSettings } from "./settings";
import { randomToken } from "./crypto";
import { logActivity, notifyLeadOwner } from "./activity";
import { rescore } from "./leads";

/** Creates a personal tracked link so we know when a specific lead opens a property / brochure. */
export async function trackedLink(
  org: Organization,
  opts: { leadId?: string | null; propertyId?: string | null; kind?: string; targetUrl?: string | null },
): Promise<string> {
  const link = await db.trackingLink.create({
    data: {
      organizationId: org.id,
      code: randomToken(9),
      leadId: opts.leadId ?? null,
      propertyId: opts.propertyId ?? null,
      kind: opts.kind ?? "property",
      targetUrl: opts.targetUrl ?? null,
    },
  });
  return appUrl(`/t/${link.code}`);
}

/** Records an open; returns the URL to redirect to. Fires "call now" intent alerts. */
export async function recordOpen(code: string, opts: { count?: boolean } = {}): Promise<string> {
  const link = await db.trackingLink.findUnique({ where: { code }, include: { organization: true, property: true, lead: true } });
  if (!link) return appUrl("/");
  const org = link.organization;
  if (opts.count === false) return destination(org.slug, link, code);
  const updated = await db.trackingLink.update({ where: { id: link.id }, data: { opens: { increment: 1 }, lastOpenedAt: new Date() } });
  if (link.propertyId) await db.property.update({ where: { id: link.propertyId }, data: { views: { increment: 1 } } });
  if (link.lead) {
    await db.lead.update({ where: { id: link.lead.id }, data: { heatScore: { increment: 1 } } });
    await logActivity({
      organizationId: org.id,
      leadId: link.lead.id,
      type: "tracking",
      title: `Opened ${link.kind.replace("_", " ")}${link.property ? `: ${link.property.title}` : ""} (${updated.opens}×)`,
    });
    const threshold = getSettings(org).automation.intentAlertOpens;
    const totalOpens = await db.trackingLink.aggregate({ where: { leadId: link.lead.id }, _sum: { opens: true } });
    const opens = totalOpens._sum.opens ?? 0;
    if (opens === threshold || (opens > threshold && opens % threshold === 0)) {
      await notifyLeadOwner(
        link.lead,
        `📈 Buying signal: ${link.lead.name} is actively looking`,
        `Opened your links ${opens} times${link.property ? `, latest: ${link.property.title}` : ""}. Call now while they're engaged.`,
      );
    }
    await rescore(link.lead.id);
  }
  return destination(org.slug, link, code);
}

function destination(slug: string, link: { targetUrl: string | null; property: { id: string } | null; lead: unknown }, code: string) {
  if (link.targetUrl) return link.targetUrl;
  if (link.property) return appUrl(`/p/${slug}/${link.property.id}?ref=${code}`);
  return appUrl(`/p/${slug}${link.lead ? `?ref=${code}` : ""}`);
}
