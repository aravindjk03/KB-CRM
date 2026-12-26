/**
 * One place that knows which environment variables the app needs. Checked when the web server
 * (src/instrumentation.ts) and the worker start, and before migrations (scripts/check-env.ts).
 *
 * In production a missing or unsafe REQUIRED value stops the process with a clear message. Everything
 * optional is only ever a warning. Messages name the variable and never include its value.
 */
type Env = Record<string, string | undefined>;

const PLACEHOLDER = /^(generate:|change-?me|your[-_ ]|example|xxx)/i; // values copied from .env.example unchanged
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(url);

export function checkEnv(env: Env): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const get = (k: string) => env[k]?.trim() || undefined;

  // ---- required
  const dbUrl = get("DATABASE_URL");
  if (!dbUrl) errors.push("DATABASE_URL is missing. Set it to your PostgreSQL connection string.");
  else if (!/^postgres(ql)?:\/\//.test(dbUrl)) errors.push("DATABASE_URL must start with postgresql://.");

  const auth = get("AUTH_SECRET");
  if (!auth) errors.push("AUTH_SECRET is missing. Generate one with: openssl rand -base64 48");
  else if (PLACEHOLDER.test(auth)) errors.push("AUTH_SECRET still has the example value, which is public. Generate one with: openssl rand -base64 48");
  else if (auth.length < 32) errors.push("AUTH_SECRET is too short. It needs at least 32 characters.");

  // Newest key first in ENCRYPTION_KEYS; older entries are only there to read old data, so only the current one is judged.
  const ring = (get("ENCRYPTION_KEYS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (ring.some((k) => !/^v\d+:.+$/.test(k))) errors.push("ENCRYPTION_KEYS is malformed. Entries look like v2:<secret>,v1:<old secret>.");
  const key = ring.length ? ring[0].replace(/^v\d+:/, "") : get("ENCRYPTION_KEY");
  if (!key) errors.push("ENCRYPTION_KEY (or ENCRYPTION_KEYS) is missing. Generate one with: openssl rand -base64 48");
  else if (PLACEHOLDER.test(key)) errors.push("The encryption key still has the example value, which is public. Generate one with: openssl rand -base64 48");
  else if (key.length < 16) errors.push("The encryption key is too short. To replace it without losing data, list a new key first in ENCRYPTION_KEYS and keep the old one after it.");
  else if (key.length < 32) warnings.push("The encryption key is shorter than 32 characters. Rotate it with ENCRYPTION_KEYS.");
  if (auth && auth === key) warnings.push("AUTH_SECRET and the encryption key are the same value. Use two different ones.");

  const app = get("APP_URL");
  // On Render the platform knows the address (scripts/start-single.sh copies it), so that alone never blocks a start
  if (!app) (get("RENDER_EXTERNAL_URL") ? warnings : errors).push("APP_URL is missing. Set it to the public address of the app, for example https://crm.youragency.com");
  else if (!URL.canParse(app) || !/^https?:$/.test(new URL(app).protocol)) errors.push("APP_URL is not a valid http(s) address.");
  else if (isLocal(app)) warnings.push("APP_URL points at this machine. Links in messages and incoming webhooks will not work for anyone else.");
  else if (!app.startsWith("https:")) warnings.push("APP_URL is not https. Sign-in cookies and Twilio webhooks need https.");

  // ---- optional, but wrong or half-finished
  const cron = get("CRON_SECRET");
  if (!cron) warnings.push("CRON_SECRET is not set. That is fine while the worker runs; GET /api/cron is switched off.");
  else if (PLACEHOLDER.test(cron) || cron.length < 16) warnings.push("CRON_SECRET is weak. Use at least 16 random characters.");

  for (const k of ["WORKER_CONCURRENCY", "TRUSTED_PROXY_HOPS", "PUBLIC_LEADS_PER_HOUR", "DOCUMENT_QUOTA_MB", "AI_TIMEOUT_MS", "AI_VOICE_TIMEOUT_MS"]) {
    const v = get(k);
    if (v && !/^[1-9]\d*$/.test(v)) warnings.push(`${k} should be a whole number above 0.`);
  }
  const ipHeader = get("CLIENT_IP_HEADER");
  if (ipHeader && !["x-forwarded-for", "x-real-ip", "cf-connecting-ip"].includes(ipHeader)) warnings.push("CLIENT_IP_HEADER is not one of x-forwarded-for, x-real-ip, cf-connecting-ip, so it is ignored.");

  /** Settings that only work together: warn when some are set and others are not. */
  const together = (what: string, keys: string[]) => {
    const missing = keys.filter((k) => !get(k));
    if (missing.length && missing.length < keys.length) warnings.push(`${what} is only partly configured. Missing: ${missing.join(", ")}.`);
  };
  together("Twilio", ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"]);
  together("Email", ["SMTP_URL", "EMAIL_FROM"]);
  together("Google sign-in", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
  together("Microsoft sign-in", ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"]);
  if (get("FACEBOOK_PAGE_TOKEN") && !get("FACEBOOK_APP_SECRET")) warnings.push("FACEBOOK_APP_SECRET is not set, so Lead Ads webhooks are refused.");
  if (get("BILLING_ENABLED") === "true") {
    const missing = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_STARTER", "STRIPE_PRICE_GROWTH", "STRIPE_PRICE_ENTERPRISE"].filter((k) => !get(k));
    if (missing.length) warnings.push(`BILLING_ENABLED is true but Stripe is incomplete, so agencies can't subscribe. Missing: ${missing.join(", ")}.`);
  }
  if (get("TWILIO_SKIP_SIGNATURE") === "true") warnings.push("TWILIO_SKIP_SIGNATURE is a testing switch. It is ignored unless APP_URL is local. Remove it.");
  if (get("OIDC_ALLOW_HTTP") === "true") warnings.push("OIDC_ALLOW_HTTP is a testing switch. Remove it.");
  return { errors, warnings };
}

/** Logs what is wrong; in production, exits when a required value is missing or unsafe. */
export function enforceEnv(who: string, env: Env = process.env) {
  const { errors, warnings } = checkEnv(env);
  const production = env.NODE_ENV === "production";
  for (const w of warnings) console.warn(`[config] ${who}: ${w}`);
  for (const e of errors) console.error(`[config] ${who}: ${e}`);
  if (errors.length && production) {
    console.error(`[config] ${who} cannot start: fix the ${errors.length} setting${errors.length > 1 ? "s" : ""} above. See .env.example.`);
    process.exit(1);
  }
}
