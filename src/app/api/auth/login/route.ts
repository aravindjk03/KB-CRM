import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { assertSameOrigin, body, errorResponse, json, HttpError } from "@/lib/api";
import { checkPassword, setSessionCookie } from "@/lib/auth";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/ratelimit";

const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-password", 10);

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { email, password } = await body(req, schema);
    // Brute-force protection: per account and per IP
    await rateLimit(`login:ip:${clientIp(req)}`, 30, 15 * 60);
    const acctKey = `login:acct:${email}`;
    const failures = await db.rateLimit.findUnique({ where: { key: acctKey } });
    if (failures && failures.count >= 8 && failures.resetAt > new Date()) throw new HttpError(429, "Too many failed attempts. Try again in 15 minutes.");
    const user = await db.user.findUnique({ where: { email } });
    // Always run bcrypt so response time doesn't reveal whether the account exists
    const ok = await checkPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.active || !ok) {
      await rateLimit(acctKey, 1000, 15 * 60, { soft: true });
      throw new HttpError(401, "Wrong email or password");
    }
    await resetRateLimit(acctKey);
    await setSessionCookie(user);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
