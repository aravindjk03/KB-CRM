import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, body, errorResponse, json, HttpError } from "@/lib/api";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { seedOrganization } from "@/lib/seed";
import { strongPassword } from "@/lib/validators";
import { recordLogin } from "@/lib/login-alerts";
import { clientIp, rateLimit } from "@/lib/ratelimit";

const schema = z.object({
  agencyName: z.string().trim().min(2).max(100),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: strongPassword,
  phone: z.string().trim().max(30).optional(),
  currency: z.enum(["INR", "USD", "AED", "GBP", "EUR", "AUD", "SGD"]).default("INR"),
  timezone: z.string().max(60).default("Asia/Kolkata"),
  demoData: z.boolean().default(true),
});

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agency";
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await rateLimit(`signup:${clientIp(req)}`, 5, 3600);
    const input = await body(req, schema);
    if (await db.user.findUnique({ where: { email: input.email } })) throw new HttpError(409, "An account with this email already exists");
    let slug = slugify(input.agencyName);
    if (await db.organization.findUnique({ where: { slug } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const selfHosted = process.env.BILLING_ENABLED !== "true";
    const org = await db.organization.create({
      data: {
        name: input.agencyName,
        slug,
        currency: input.currency,
        timezone: input.timezone,
        plan: selfHosted ? "SELF_HOSTED" : "TRIAL",
        trialEndsAt: selfHosted ? null : new Date(Date.now() + 14 * 86400_000),
      },
    });
    const user = await db.user.create({
      data: {
        organizationId: org.id,
        email: input.email,
        name: input.name,
        phone: input.phone,
        passwordHash: await hashPassword(input.password),
        role: "OWNER",
      },
    });
    await seedOrganization(org.id, user.id, { demo: input.demoData });
    await setSessionCookie(user);
    await recordLogin(user, req, "password");
    return json({ ok: true, slug });
  } catch (e) {
    return errorResponse(e);
  }
}
