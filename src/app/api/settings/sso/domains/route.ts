import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { getSso } from "@/lib/sso";
import { domainStatus, syncDomains, verifyDomain } from "@/lib/sso-domains";

/** The agency's SSO domains, whether each is verified, and the DNS record that proves it. */
export const GET = route("admin", async (_req, user) => {
  const configured = getSso(user.organization).allowedDomains ?? [];
  // A domain saved by the previous app version during a rolling deploy has no proof row yet
  await syncDomains(user.organizationId, configured);
  return json({ domains: await domainStatus(user.organizationId, configured) });
});

/** Checks the DNS record now. */
export const POST = route("admin", async (req, user) => {
  const { domain } = await body(req, z.object({ domain: z.string().trim().toLowerCase().max(253) }).strict());
  if (!getSso(user.organization).allowedDomains?.includes(domain)) throw new HttpError(404, "Save this domain in the SSO settings first");
  await rateLimit(`sso-verify:${user.organizationId}`, 20, 600);
  const result = await verifyDomain(user.organizationId, domain);
  if (result.verified) await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "settings.sso_domain_verified", { type: "organization", id: user.organizationId }, { domain }, clientIp(req));
  return json(result);
});
