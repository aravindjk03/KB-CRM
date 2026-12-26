import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/ratelimit";
import { domainStatus, hasUsableDomain, isPublicMailDomain, provenElsewhere, syncDomains } from "@/lib/sso-domains";

const domain = z.string().trim().toLowerCase().regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Invalid domain");

const schema = z
  .object({
    enforce: z.boolean(),
    providers: z.array(z.enum(["google", "microsoft", "oidc"])).max(3),
    allowedDomains: z.array(domain).max(10),
    autoProvision: z.boolean(),
    defaultRole: z.enum(["ADMIN", "MANAGER", "AGENT", "TELECALLER"]),
    microsoftTenantId: z.string().trim().regex(/^[0-9a-fA-F-]{36}$/, "Tenant ID is a GUID").or(z.literal("")),
    oidc: z.object({ issuer: z.string().trim().url().refine((u) => u.startsWith("https://") || process.env.OIDC_ALLOW_HTTP === "true", "Issuer must use https").or(z.literal("")), clientId: z.string().trim().max(200), label: z.string().trim().max(40) }).partial().strict(),
  })
  .strict();

export const PATCH = route("admin", async (req, user) => {
  const input = await body(req, schema);
  if (input.allowedDomains.some((d) => isPublicMailDomain(d))) throw new HttpError(400, "Public email domains (gmail.com, outlook.com…) can't be used for company SSO");
  input.allowedDomains = Array.from(new Set(input.allowedDomains));
  if (await provenElsewhere(user.organizationId, input.allowedDomains)) throw new HttpError(409, "One of these domains is already verified by another workspace");
  if (input.providers.includes("microsoft") && !input.microsoftTenantId) throw new HttpError(400, "Microsoft sign-in needs your Azure tenant ID (protects against cross-tenant account spoofing)");
  if (input.enforce && !input.providers.length) throw new HttpError(400, "Enable at least one provider before enforcing SSO");
  if (input.enforce && !(await hasUsableDomain(user.organizationId, input.allowedDomains))) throw new HttpError(400, "Verify at least one of your email domains before requiring SSO");
  await db.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: user.organizationId }, data: { sso: input as unknown as Prisma.InputJsonValue } });
    await syncDomains(user.organizationId, input.allowedDomains, tx);
  });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "settings.sso_updated", { type: "organization", id: user.organizationId }, { providers: input.providers, enforce: input.enforce, domains: input.allowedDomains }, clientIp(req));
  return json({ ok: true, domains: await domainStatus(user.organizationId, input.allowedDomains) });
});
