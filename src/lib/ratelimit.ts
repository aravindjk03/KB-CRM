import { db } from "./db";
import { HttpError } from "./errors";

/**
 * Fixed-window rate limiter stored in Postgres, so limits hold across instances and restarts.
 * Returns the current count; throws 429 when over the limit (unless `soft`).
 */
export async function rateLimit(key: string, limit: number, windowSec: number, opts: { soft?: boolean } = {}) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, now() + make_interval(secs => ${windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" < now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < now() THEN now() + make_interval(secs => ${windowSec}) ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 0);
  if (count > limit && !opts.soft) throw new HttpError(429, "Too many requests. Please wait a few minutes and try again.");
  return count;
}

export async function resetRateLimit(key: string) {
  await db.rateLimit.deleteMany({ where: { key } });
}

/**
 * Client IP. Behind a reverse proxy/CDN the proxy appends the real client IP as the LAST
 * X-Forwarded-For entry; earlier entries are client-controlled and must not be trusted.
 * Set TRUSTED_PROXY_HOPS if more than one proxy sits in front of the app.
 */
export function clientIp(req: Request): string {
  // Only trust x-real-ip when the platform/proxy is known to set it (e.g. Vercel, nginx with real_ip).
  // cf-connecting-ip: hosts that sit behind Cloudflare (e.g. Render), which overwrites any client-sent value.
  const trusted = process.env.CLIENT_IP_HEADER;
  if (trusted === "x-real-ip" || trusted === "cf-connecting-ip") {
    const real = req.headers.get(trusted);
    if (real) return real.trim();
  }
  const xff = (req.headers.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS || 1));
  return xff[Math.max(0, xff.length - hops)] || "unknown";
}

// Opportunistic cleanup of expired windows
export async function sweepRateLimits() {
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 3600_000) } } });
}
