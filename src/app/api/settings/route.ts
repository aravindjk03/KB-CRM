import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

const schema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  currency: z.string().length(3).optional(),
  timezone: z.string().max(60).optional(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoUrl: z.string().url().nullable().optional().or(z.literal("")),
  settings: z.record(z.string(), z.unknown()).optional(), // deep-partial OrgSettings
});

export const PATCH = route("admin", async (req, user) => {
  const input = await body(req, schema);
  const current = getSettings(user.organization);
  const merged = input.settings ? deepMerge(current as unknown as Record<string, unknown>, input.settings) : current;
  const org = await db.organization.update({
    where: { id: user.organizationId },
    data: {
      name: input.name,
      currency: input.currency,
      timezone: input.timezone,
      brandColor: input.brandColor,
      logoUrl: input.logoUrl === "" ? null : input.logoUrl,
      settings: merged as unknown as Prisma.InputJsonValue,
    },
  });
  return json({ ok: true, settings: getSettings(org) });
});

function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const av = a[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && av && typeof av === "object" && !Array.isArray(av) ? deepMerge(av as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out;
}
