import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { strongPassword } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

/** Admin sets a temporary password for a team member (e.g. forgotten password). Signs them out everywhere. */
export const POST = route("admin", async (req, user, ctx: Ctx) => {
  const { password } = await body(req, z.object({ password: strongPassword }));
  const id = (await ctx.params).id;
  const target = await db.user.findFirst({ where: { id, organizationId: user.organizationId } });
  if (!target) throw new HttpError(404, "User not found");
  if (target.role === "OWNER" && user.role !== "OWNER") throw new HttpError(403, "Only the owner can reset the owner's password");
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), tokenVersion: { increment: 1 } } });
  return json({ ok: true });
});
