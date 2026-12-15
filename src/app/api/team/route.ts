import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { checkLimit } from "@/lib/billing";
import { strongPassword } from "@/lib/validators";

export const POST = route("admin", async (req, user) => {
  const input = await body(req, z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(30).optional(),
    role: z.enum(["ADMIN", "MANAGER", "AGENT", "TELECALLER"]),
    password: strongPassword,
    areas: z.array(z.string().max(80)).default([]),
    languages: z.array(z.string().max(40)).default([]),
  }));
  await checkLimit(user.organization, "users");
  if (await db.user.findUnique({ where: { email: input.email } })) throw new HttpError(409, "Email already in use");
  const { password, ...rest } = input;
  const created = await db.user.create({ data: { ...rest, organizationId: user.organizationId, passwordHash: await hashPassword(password) } });
  return json({ user: { id: created.id, email: created.email } }, 201);
});
