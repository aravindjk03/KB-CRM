import { db } from "@/lib/db";
import { CORS_HEADERS, errorResponse } from "@/lib/api";
import { createLead, leadInput } from "@/lib/leads";
import { HttpError } from "@/lib/errors";
import { NextResponse } from "next/server";

/**
 * Public lead capture used by the embeddable widget, hosted form, property pages and referral links.
 * Rate-limited per IP in-memory (use your CDN/WAF for production-grade limits).
 */
const hits = new Map<string, { n: number; t: number }>();

export function OPTIONS() {
  return new Response(null, { headers: CORS_HEADERS });
}

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const now = Date.now();
    const h = hits.get(ip);
    if (h && now - h.t < 60_000 && h.n >= 10) throw new HttpError(429, "Too many submissions, try again shortly");
    hits.set(ip, h && now - h.t < 60_000 ? { n: h.n + 1, t: h.t } : { n: 1, t: now });

    const org = await db.organization.findUnique({ where: { slug: (await ctx.params).slug } });
    if (!org) throw new HttpError(404, "Unknown agency");
    const raw = (await req.json()) as Record<string, unknown>;
    if (raw.website) return NextResponse.json({ ok: true }, { headers: CORS_HEADERS }); // honeypot
    const input = leadInput.parse({ ...raw, source: typeof raw.source === "string" ? raw.source.slice(0, 60) : "website" });
    let referredById: string | null = null;
    if (typeof raw.ref === "string" && raw.ref) {
      const referrer = await db.lead.findFirst({ where: { referralCode: raw.ref, organizationId: org.id } });
      if (referrer) {
        referredById = referrer.id;
        input.source = "referral";
      }
    }
    const res = await createLead(org, input, { referredById });
    if (referredById && !res.duplicate) {
      await db.activity.create({ data: { organizationId: org.id, leadId: referredById, type: "system", title: `Referred a new lead: ${res.lead.name}` } });
    }
    return NextResponse.json({ ok: true, duplicate: res.duplicate }, { headers: CORS_HEADERS });
  } catch (e) {
    const r = errorResponse(e);
    Object.entries(CORS_HEADERS).forEach(([k, v]) => r.headers.set(k, v));
    return r;
  }
}
