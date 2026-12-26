import { z } from "zod";
import { db } from "@/lib/db";
import { CORS_HEADERS, errorResponse, parseJson } from "@/lib/api";
import { createLead, leadInput } from "@/lib/leads";
import { HttpError } from "@/lib/errors";
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { countryCodeFor, normalizePhone } from "@/lib/phone";
import { followUpFor, type FollowUp } from "@/lib/follow-up";
import { notifyLeadOwner } from "@/lib/activity";

/**
 * Public lead capture used by the embeddable widget, hosted form, property pages and referral links.
 * Abuse controls (anyone on the internet can call this):
 *  - per-IP limit (Postgres-backed, works across instances)
 *  - per-phone-number limit, so one victim can't be submitted over and over
 *  - per-agency velocity limit: beyond PUBLIC_LEADS_PER_HOUR the lead is still saved, but automated
 *    calls/messages are held for human review — this stops "call bombing" / toll fraud.
 */

export function OPTIONS() {
  return new Response(null, { headers: CORS_HEADERS });
}

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const ip = clientIp(req);
    await rateLimit(`public:ip:${ip}`, 5, 600);

    const org = await db.organization.findUnique({ where: { slug: (await ctx.params).slug } });
    if (!org) throw new HttpError(404, "Unknown agency");
    const raw = z.record(z.string(), z.unknown()).parse(parseJson(await req.text()));
    const input = leadInput.parse({ ...raw, source: typeof raw.source === "string" ? raw.source.slice(0, 60) : "website" });
    // honeypot: answers exactly like a real enquiry, but saves nothing
    if (raw.website) return NextResponse.json({ ok: true, followUp: await followUpFor(org, input) }, { headers: CORS_HEADERS });
    let referredById: string | null = null;
    if (typeof raw.ref === "string" && raw.ref) {
      const referrer = await db.lead.findFirst({ where: { referralCode: raw.ref, organizationId: org.id } });
      if (referrer) {
        referredById = referrer.id;
        input.source = "referral";
      }
    }
    const phone = normalizePhone(input.phone, countryCodeFor(org));
    if (phone) await rateLimit(`public:phone:${org.id}:${phone}`, 3, 86400);
    const hourly = await rateLimit(`public:org:${org.id}`, Number.MAX_SAFE_INTEGER, 3600, { soft: true });
    const limit = Number(process.env.PUBLIC_LEADS_PER_HOUR || 60);
    const hold = hourly > limit;
    if (hold) input.tags = [...(input.tags ?? []), "needs-review"];
    // Worked out before saving, so it can't depend on whether this person already exists
    const followUp: FollowUp = hold ? { next: "person" } : await followUpFor(org, input);
    const res = await createLead(org, input, { referredById, skipAutomation: hold });
    if (hold && hourly === limit + 1) {
      await notifyLeadOwner({ id: res.lead.id, organizationId: org.id, assignedToId: null }, "Unusual spike in website enquiries", `More than ${limit} public enquiries in the last hour. Automatic calls/messages are paused for new ones until reviewed (tag: needs-review).`);
    }
    if (referredById && !res.duplicate) {
      await db.activity.create({ data: { organizationId: org.id, leadId: referredById, type: "system", title: `Referred a new lead: ${res.lead.name}` } });
    }
    // Never reveal whether this person already exists (privacy / enumeration)
    return NextResponse.json({ ok: true, followUp }, { headers: CORS_HEADERS });
  } catch (e) {
    const r = await errorResponse(e);
    Object.entries(CORS_HEADERS).forEach(([k, v]) => r.headers.set(k, v));
    return r;
  }
}
