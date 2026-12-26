import { NextResponse, type NextRequest } from "next/server";
import { requestIdFrom } from "@/lib/request-id";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * 1. Gives every request an id (or keeps a sane one from the load balancer), passes it on to the page or
 *    route, and returns it as x-request-id. Error logs and 500 responses carry the same id.
 * 2. Protects the dashboard. API routes check auth themselves.
 */
export async function proxy(req: NextRequest) {
  const id = requestIdFrom(req.headers.get("x-request-id"));
  const path = req.nextUrl.pathname;
  // PostgreSQL can't look up text with a NUL character, and no real link contains one
  if (/%00/.test(req.url)) return new NextResponse("Bad request", { status: 400, headers: { "x-request-id": id } });
  let res: NextResponse;
  if ((path === "/app" || path.startsWith("/app/")) && !(await verifySession(req.cookies.get(SESSION_COOKIE)?.value))) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", path);
    res = NextResponse.redirect(url);
  } else {
    const headers = new Headers(req.headers);
    headers.set("x-request-id", id);
    res = NextResponse.next({ request: { headers } });
  }
  res.headers.set("x-request-id", id);
  return res;
}

// Everything except build output and the static files in public/. /app must always match: it is the sign-in check.
export const config = { matcher: ["/((?!_next/|brand/|demo/|favicon.ico).*)"] };
