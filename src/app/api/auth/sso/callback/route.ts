import { cookies } from "next/headers";
import { HttpError } from "@/lib/errors";
import { appUrl } from "@/lib/settings";
import { finishSso, resolveSsoUser } from "@/lib/sso";
import { setSessionCookie } from "@/lib/auth";
import { recordLogin } from "@/lib/login-alerts";
import { clientIp } from "@/lib/ratelimit";
import { currentRequestId, logError } from "@/lib/log";

/** Redirect URI to register with Google / Microsoft / your OIDC provider: {APP_URL}/api/auth/sso/callback */
export async function GET(req: Request) {
  const jar = await cookies();
  try {
    const profile = await finishSso(jar.get("pp_sso")?.value, new URL(req.url).searchParams);
    jar.delete({ name: "pp_sso", path: "/api/auth/sso" });
    const user = await resolveSsoUser(profile, clientIp(req));
    if (!user.active) throw new HttpError(403, "Your account is deactivated");
    await setSessionCookie(user);
    await recordLogin(user, req, profile.provider);
    return Response.redirect(appUrl(profile.next), 302);
  } catch (e) {
    let msg = e instanceof HttpError ? e.message : "";
    if (!msg) {
      const requestId = await currentRequestId();
      logError("sso.callback_failed", e, { requestId });
      msg = `Single sign-on failed. Please try again. Reference: ${requestId}`;
    }
    return Response.redirect(appUrl(`/login?error=${encodeURIComponent(msg)}`), 302);
  }
}
