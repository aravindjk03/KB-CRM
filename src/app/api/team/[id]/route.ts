import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

/** Admins edit anyone; users can edit their own phone/areas/languages. */
export const PATCH = route("user", async (req, user, ctx: Ctx) => {
  const id = (await ctx.params).id;
  const input = await body(req, z.object({
    name: z.string().trim().min(1).max(100).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    role: z.enum(["ADMIN", "MANAGER", "AGENT", "TELECALLER"]).optional(),
    active: z.boolean().optional(),
    areas: z.array(z.string().max(80)).optional(),
    languages: z.array(z.string().max(40)).optional(),
  }));
  if (id !== user.id && !isAdmin(user)) throw new HttpError(403, "Admin access required");
  if (id === user.id && (input.role || input.active === false)) throw new HttpError(400, "You can't change your own role or deactivate yourself");
  const target = await db.user.findFirst({ where: { id, organizationId: user.organizationId } });
  if (!target) throw new HttpError(404, "User not found");
  if (target.role === "OWNER" && (input.role || input.active === false)) throw new HttpError(400, "The owner can't be demoted");
  await db.user.update({ where: { id }, data: { ...input, ...(input.active === false ? { tokenVersion: { increment: 1 } } : {}) } });
  return json({ ok: true });
});
