import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { getSecrets } from "@/lib/settings";
import { createLead } from "@/lib/leads";
import { safely } from "@/lib/api";

/**
 * Facebook / Instagram Lead Ads.
 * Callback URL: {APP_URL}/api/webhooks/facebook?org=<your-agency-slug>
 * Subscribe your Page to the "leadgen" field. Needs a Page access token with leads_retrieval.
 */
export const GET = safely(async (req: Request) => {
  const u = new URL(req.url);
  const org = await db.organization.findUnique({ where: { slug: u.searchParams.get("org") || "" } });
  const verify = org ? getSecrets(org).facebookVerifyToken : null;
  if (org && verify && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === verify) {
    return new Response(u.searchParams.get("hub.challenge") || "");
  }
  return new Response("forbidden", { status: 403 });
});

export const POST = safely(async (req: Request) => {
  const u = new URL(req.url);
  const org = await db.organization.findUnique({ where: { slug: u.searchParams.get("org") || "" } });
  if (!org) return new Response("unknown org", { status: 404 });
  const raw = await req.text();
  const appSecret = process.env.FACEBOOK_APP_SECRET;
  if (!appSecret) return new Response("FACEBOOK_APP_SECRET not configured", { status: 503 });
  {
    const sig = req.headers.get("x-hub-signature-256")?.replace("sha256=", "") || "";
    const expected = createHmac("sha256", appSecret).update(raw).digest("hex");
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return new Response("bad signature", { status: 401 });
  }
  const token = getSecrets(org).facebookPageToken;
  const payload = JSON.parse(raw) as { entry?: { changes?: { field: string; value: { leadgen_id: string; form_id?: string } }[] }[] };
  for (const entry of payload.entry ?? []) {
    for (const ch of entry.changes ?? []) {
      if (ch.field !== "leadgen" || !token) continue;
      const res = await fetch(`https://graph.facebook.com/v21.0/${ch.value.leadgen_id}?access_token=${encodeURIComponent(token)}`);
      if (!res.ok) continue;
      const lead = (await res.json()) as { id: string; field_data: { name: string; values: string[] }[] };
      const f = (n: string) => lead.field_data.find((x) => x.name.toLowerCase().includes(n))?.values?.[0];
      await createLead(org, {
        name: f("full_name") || f("name") || "Facebook lead",
        phone: f("phone"),
        email: f("email") || null,
        source: "facebook",
        locations: f("city") ? [f("city")!] : [],
        notes: lead.field_data.map((x) => `${x.name}: ${x.values.join(", ")}`).join("\n"),
        externalId: lead.id,
        // Lead Ads forms carry the advertiser's privacy notice and the person's explicit submission
        consent: true,
      });
    }
  }
  return new Response("ok");
});
