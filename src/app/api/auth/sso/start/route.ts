import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { appUrl } from "@/lib/settings";
import { getSso, startSso, type ProviderId } from "@/lib/sso";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { currentRequestId, logError } from "@/lib/log";

/** GET /api/auth/sso/start?provider=google|microsoft|oidc&org=<slug>&next=/app */
export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    await rateLimit(`sso:${clientIp(req)}`, 30, 600);
    const provider = u.searchParams.get("provider") as ProviderId;
    if (!["google", "microsoft", "oidc"].includes(provider)) throw new HttpError(400, "Unknown sign-in provider");
    const slug = u.searchParams.get("org");
    const org = slug ? await db.organization.findUnique({ where: { slug } }) : null;
    if (slug && !org) throw new HttpError(404, "Workspace not found");
    if (provider === "oidc" && !org) throw new HttpError(400, "Enter your work email to find your company's sign-in");
    if (org && !(getSso(org).providers ?? []).includes(provider)) throw new HttpError(403, "This sign-in method isn't enabled for that workspace");
    const { url, cookie } = await startSso(provider, org, u.searchParams.get("next") || "/app");
    (await cookies()).set("pp_sso", cookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/sso", maxAge: 600 });
    return Response.redirect(url, 302);
  } catch (e) {
    let msg = e instanceof HttpError ? e.message : "";
    if (!msg) {
      const requestId = await currentRequestId();
      logError("sso.start_failed", e, { requestId });
      msg = `Sign-in failed. Reference: ${requestId}`;
    }
    return Response.redirect(appUrl(`/login?error=${encodeURIComponent(msg)}`), 302);
  }
}
