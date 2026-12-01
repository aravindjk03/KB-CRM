import { z } from "zod";
import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { checkPassword, setSessionCookie } from "@/lib/auth";

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const { email, password } = await body(req, schema);
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !user.active || !(await checkPassword(password, user.passwordHash))) throw new HttpError(401, "Wrong email or password");
    await setSessionCookie(user);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
