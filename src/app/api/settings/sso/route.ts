import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/ratelimit";

const domain = z.string().trim().toLowerCase().regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Invalid domain");
const PUBLIC_MAIL = ["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "yahoo.co.in", "icloud.com", "rediffmail.com", "proton.me", "protonmail.com"];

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
  if (input.allowedDomains.some((d) => PUBLIC_MAIL.includes(d))) throw new HttpError(400, "Public email domains (gmail.com, outlook.com…) can't be used for company SSO");
  const taken = await db.organization.findMany({ where: { id: { not: user.organizationId }, OR: input.allowedDomains.map((d) => ({ sso: { path: ["allowedDomains"], array_contains: [d] } })) }, select: { id: true } });
  if (input.allowedDomains.length && taken.length) throw new HttpError(409, "One of these domains is already claimed by another workspace");
  if (input.providers.includes("microsoft") && !input.microsoftTenantId) throw new HttpError(400, "Microsoft sign-in needs your Azure tenant ID (protects against cross-tenant account spoofing)");
  if (input.enforce && !input.providers.length) throw new HttpError(400, "Enable at least one provider before enforcing SSO");
  await db.organization.update({ where: { id: user.organizationId }, data: { sso: input as unknown as Prisma.InputJsonValue } });
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "settings.sso_updated", { type: "organization", id: user.organizationId }, { providers: input.providers, enforce: input.enforce, domains: input.allowedDomains }, clientIp(req));
  return json({ ok: true });
});
