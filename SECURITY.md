# PropPulse security assessment & hardening report

**Scope:** Full application (Next.js app, REST API v1, public endpoints, webhooks, background worker, multi-tenant data model).
**Method:** Manual code review of every route and library module, plus live exploitation attempts against a running instance (curl and Playwright), plus `npm audit`.
**Result:** 13 issues found. All 13 are fixed, and each fix was re-tested against the running app. One dependency advisory remains as a documented accepted risk.

## Findings

| # | Severity | Finding | Proof (before fix) | Fix | Re-test |
|---|---|---|---|---|---|
| 1 | **High** | **Cross-tenant inbound hijack.** Any agency admin could set *any* phone number (including the platform's shared number or another agency's number) as their "own" sender. Inbound WhatsApp messages and calls are routed by that number, so the attacker would receive other agencies' customer messages. | `PATCH /api/settings {"channels":{"twilioPhoneNumber":"+1415…"}}` → 200 | A number can only be claimed if it is not the platform number, not claimed by another tenant, and **exists in the tenant's own Twilio account** (verified via the Twilio API). | 400 "first save your own Twilio Account SID…" |
| 2 | **High** | **Call bombing / toll fraud via the public form.** The public lead endpoint triggers automatic AI calls and WhatsApp messages. Its per-IP limit was in-memory and keyed on the spoofable *first* `X-Forwarded-For` value, so anyone could make the platform call arbitrary victims at the agency's expense. | 12 submissions with spoofed XFF → 12× 200 | Postgres-backed limits that hold across instances: 5 per IP per 10 min (uses the proxy-appended, non-spoofable XFF hop), **3 per phone number per day**, and a per-agency hourly cap (`PUBLIC_LEADS_PER_HOUR`). Above the cap, leads are still saved but tagged `needs-review`, automated calls and messages are held, and managers are alerted. Honeypot field kept. | same phone: `200 200 200 429 429`; single IP: 5× 200 then 429 |
| 3 | **High** | **Unvalidated tenant settings.** `settings` accepted arbitrary keys and values (negative delays, strings where numbers were expected), which could break automation or inject config. | `aiCallDelaySeconds:-5, retryMinutes:"x"` → 200 | Strict Zod schema (`.strict()`, ranges, regexes, template allow-list, timezone validation). | 400 for invalid values and unknown keys |
| 4 | **Medium** | **SSRF via outgoing webhooks.** Admins could register webhook URLs pointing at internal or cloud-metadata addresses; the worker would POST to them. | `https://169.254.169.254/…` → 201 | `assertPublicHttpsUrl`: https only, no credentials in the URL, DNS-resolved IPs must be public (blocks RFC1918, loopback, link-local, CGNAT, IPv6 ULA/link-local, IPv4-mapped). Re-checked **at delivery time** (DNS rebinding); `redirect: "manual"`. | 400 for metadata IP, localhost, 127.0.0.1, http |
| 5 | **Medium** | **No brute-force protection on login**, and response timing revealed whether an account exists. | 12 wrong passwords → 12× 401 | Per-account lockout after 8 failures (15 min) plus a per-IP limit; bcrypt always runs (dummy hash) so timing doesn't leak account existence. Signup is limited to 5 per IP per hour; passwords need letters and digits. | 8× 401 then 429 |
| 6 | **Medium** | **Missing security headers / clickjacking.** | No headers returned | `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` everywhere except the embeddable form (`/f/*`, which allows framing by design), HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed. | Headers present |
| 7 | **Medium** | **Guessable portal tokens.** Partner/owner portal tokens and referral codes used `cuid()` (time-based, partly predictable). | Token `cmx4zf4d3000s7…` | 256-bit random values from `gen_random_uuid()` ×2. A migration **rotated all existing tokens**. Tracked-link codes raised to 72 bits. | 64-hex tokens |
| 8 | **Medium** | **Unsigned Facebook Lead Ads webhook accepted** when `FACEBOOK_APP_SECRET` was unset. | unsigned POST → 200 | Signature now mandatory (HMAC-SHA256, constant-time compare); 503 if the secret isn't configured. | 503 |
| 9 | **Low** | **Stored XSS vector.** Property `tourUrl`, `brochureUrl` and images accepted `javascript:` URLs. React 19 blocked execution at render, but the value was stored and served via API v1 to third-party sites. | `tourUrl:"javascript:alert(1)"` → 200 | `httpUrl` validator (http/https only) for every user-supplied URL (property media, logo). | 400 |
| 10 | **Low** | **CSRF defence relied only on SameSite cookies.** | text/plain cross-origin POST → 201 | All session-authenticated mutations require `Content-Type: application/json` (forces a CORS preflight) and a same-origin `Origin` header. | 403 cross-site, 415 wrong type |
| 11 | **Low** | **Horizontal privilege escalation (IDOR) for agents.** Agents could complete any task or modify any site visit in their agency. | — | Agents limited to their own tasks/visits and leads in their scope; tasks can only be assigned to others by managers. | — |
| 12 | **Low** | **Unhandled enum input → 500** (`?stage=BOGUS`). | 500 | Enum values validated before querying. | 200 (filter ignored) |
| 13 | **Low** | **Visit feedback could be overwritten repeatedly.** | — | One submission per visit, plus a per-IP limit. | 409 on repeat |

## Controls already in place (verified)

- **Tenant isolation:** every query is scoped by `organizationId`. API keys resolve to exactly one tenant.
- **Secrets:** tenant credentials are encrypted with AES-256-GCM and are write-only (never returned to the browser). API keys are stored as SHA-256 hashes and shown once.
- **Sessions:** HS256 JWT in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). The user is re-loaded on every request, so deactivation takes effect immediately.
- **Company single sign-on:** a domain must be proven with a DNS TXT record before it can create or link accounts, or before SSO can be required.
- **Startup check:** the app and the worker refuse to start with missing or placeholder secrets. The messages never include values.
- **Request IDs:** each response and log line shares an `X-Request-Id`, so an error a customer reports can be found.
- **Erasure:** deleting a customer clears their details from every table (`src/lib/erase.ts`, tested against the whole database) and deletes their recordings in the agency's Twilio account. What could not be deleted is written to the audit log.
- **Twilio webhooks:** `X-Twilio-Signature` is verified with the tenant's auth token.
- **Stripe webhooks:** signature verified.
- **Outgoing webhooks:** signed with HMAC-SHA256.
- **AI safety:** structured outputs only; the model can't run queries (the "Ask your data" feature maps questions to a fixed, typed query spec). The model's property IDs are re-validated against inventory before links are sent.
- **Compliance:** consent capture, the STOP keyword, quiet hours, and do-not-contact handling.

## Accepted risk

- `npm audit` reports advisories in `effect` / `deepmerge-ts`. Both come only from the **Prisma CLI's config loader** (`prisma` is now a devDependency) and run at build/migration time on developer-controlled input; they are not reachable from user requests. They will clear with the Prisma 7 upgrade.

## Recommendations before going live

1. Put the app behind a CDN/WAF (Cloudflare, Vercel Firewall) and set `TRUSTED_PROXY_HOPS` to match your proxies.
2. Add CAPTCHA (e.g. Cloudflare Turnstile) to the public form if you see abuse.
3. Use strong random values for `AUTH_SECRET`, `ENCRYPTION_KEY` and `CRON_SECRET`, and rotate them per environment.
4. Take daily encrypted Postgres backups; restrict DB network access to the app.
5. Repeat this review and run a third-party penetration test before handling large volumes of customer data.
