import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, body, errorResponse, json } from "@/lib/api";
import { getSso } from "@/lib/sso";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/** "Sign in with SSO": find the workspace + provider for a work email's domain. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await rateLimit(`sso-discover:${clientIp(req)}`, 20, 600);
    const { email } = await body(req, z.object({ email: z.string().trim().toLowerCase().email() }));
    const domain = email.split("@")[1];
    const orgs = await db.organization.findMany({ where: { sso: { path: ["allowedDomains"], array_contains: [domain] } }, select: { slug: true, name: true, sso: true } });
    if (orgs.length !== 1) return json({ found: false });
    const cfg = getSso(orgs[0]);
    return json({ found: true, org: orgs[0].slug, name: orgs[0].name, providers: cfg.providers ?? [], label: cfg.oidc?.label ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
