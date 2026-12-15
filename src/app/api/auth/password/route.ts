import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword, hashPassword, setSessionCookie } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { strongPassword } from "@/lib/validators";

/** Change own password. Signs out every other device (tokenVersion bump) and re-issues this session. */
export const POST = route("user", async (req, user) => {
  const { current, next } = await body(req, z.object({ current: z.string().min(1).max(200), next: strongPassword }));
  await rateLimit(`pwchange:${user.id}`, 10, 3600);
  if (!(await checkPassword(current, user.passwordHash))) throw new HttpError(400, "Current password is incorrect");
  if (current === next) throw new HttpError(400, "New password must be different");
  const updated = await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), tokenVersion: { increment: 1 } },
  });
  await setSessionCookie(updated);
  return json({ ok: true });
});
