import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, body, errorResponse, json } from "@/lib/api";
import { getSso } from "@/lib/sso";
import { workspaceForDomain } from "@/lib/sso-domains";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/** "Sign in with SSO": find the workspace + provider for a work email's domain. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await rateLimit(`sso-discover:${clientIp(req)}`, 20, 600);
    const { email } = await body(req, z.object({ email: z.string().trim().toLowerCase().email() }));
    const domain = email.split("@")[1];
    // Only a workspace that has proven it owns the domain may send people to its identity provider.
    const orgId = await workspaceForDomain(domain);
    const org = orgId ? await db.organization.findUnique({ where: { id: orgId }, select: { slug: true, name: true, sso: true } }) : null;
    if (!org) return json({ found: false });
    const cfg = getSso(org);
    return json({ found: true, org: org.slug, name: org.name, providers: cfg.providers ?? [], label: cfg.oidc?.label ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
