# PropPulse — full code audit (security + functional)

**Date:** 15 Dec 2026 · **Codebase:** ~10,000 lines of TypeScript (Next.js 16, Prisma/Postgres) · **Status: all findings fixed, all tests green**

## 1. How the audit was done

| Layer | Tool / method | Result |
|---|---|---|
| Static security analysis | Semgrep rule packs: `typescript`, `nextjs`, `owasp-top-ten`, `secrets` | 1 finding → fixed → **0** |
| Type safety | `tsc --noEmit` (strict) | **0 errors** |
| Lint | ESLint (Next.js + React hooks rules) | **0 errors** |
| Dependencies | `npm audit --omit=dev` | 0 critical; 4 high, all in the Prisma **CLI** (build-time only, see §5) |
| Manual review | Every API route, library module and page, read line by line | 10 new findings (below), on top of the 13 fixed in the first assessment (`SECURITY.md`) |
| Live attack testing | curl/Playwright against a running instance | Each finding reproduced before the fix and verified after it |
| Automated tests | **56 unit + 44 integration tests** (Vitest), run in CI on every push | **100/100 passing**, re-runnable |

## 2. Findings from this audit (all fixed)

| # | Severity | Area | Finding | Fix | Proven by test |
|---|---|---|---|---|---|
| A1 | **High** | Data integrity | **Partial updates silently reset data.** `PATCH /api/properties/:id {price}` also wiped photos and amenities, reset SOLD/ON_HOLD to AVAILABLE and turned rentals into sales, because default values were applied on update. Sequences had the same bug (a paused sequence was re-activated). | Separate *create* schemas (with defaults) from *patch* schemas (no defaults). | `properties › partial updates keep photos, status and listing type`; unit `partial updates never reset untouched fields` |
| A2 | **High** | Sessions | **No session revocation, no password change.** A stolen or old session stayed valid for 30 days even after deactivation or a password change, and users had no way to change their password. | `tokenVersion` on users, embedded in the session token and checked on every request. Changing the password, an admin reset or deactivation signs the user out everywhere. Added "Change password" (profile) and "Reset password" (admin), in all 3 languages. | `changing password signs out other sessions`, `deactivating a member kills their session immediately`, `admin can reset a member's password` |
| A3 | **Medium** | Privacy | **Customer enumeration.** The public enquiry endpoint answered `duplicate: true` for existing customers, so anyone could test whether a phone number belongs to an agency's client. | Always responds `{ ok: true }`. | `accepts enquiries without revealing whether the person already exists` |
| A4 | **Medium** | Functional / trust | **False "buying signal" alerts.** WhatsApp, iMessage, Slack, etc. fetch link previews the moment a link is sent, which counted as the customer opening it and triggered "call now" alerts. | Link-preview bots and scripts are redirected but not counted. | `counts human opens but ignores link-preview bots` |
| A5 | **Medium** | Injection | **HTML attribute injection in emails.** The plain-text→HTML converter only escaped `&` and `<`, so a URL containing `"` could inject attributes into the email markup. | Full HTML escaping, and links built from escaped URLs only. | unit `links URLs without allowing attribute injection` |
| A6 | **Medium** | Cryptography | **AES-GCM without a fixed tag length** (Semgrep `gcm-no-tag-length`). This permits shorter, forgeable authentication tags. | `authTagLength: 16` on encrypt and decrypt, plus a minimum-length check. | unit `detects tampering`, `rejects truncated ciphertext` |
| A7 | **Low** | Robustness | "Ask your data" crashed (500) if the AI returned an unknown pipeline stage. | AI output filtered to valid stages. | — |
| A8 | **Low** | Performance | New listing → matching leads did one DB query per lead (N+1); slow for large lead lists. | Single prefetch query. | covered by automation tests |
| A9 | **Low** | CSRF | Login, signup and logout weren't origin-checked (login-CSRF / forced logout). | Same-origin check on all auth endpoints. | `blocks cross-site and non-JSON mutations` |
| A10 | **Low** | Hardening | The cron secret was compared non-constant-time; `x-real-ip` was trusted unconditionally (spoofable without a proxy); token-bearing pages (portals, referral, feedback) were indexable by search engines. | `timingSafeEqual`; `CLIENT_IP_HEADER` opt-in; `noindex` on token pages. | `cron endpoint › requires the secret` |

Earlier assessment (see `SECURITY.md`): 13 findings fixed, including cross-tenant number hijack, call-bombing, SSRF, brute force, missing headers, guessable tokens and `javascript:` URLs. All of those are now also locked in by automated tests.

## 3. What the automated tests cover

**Unit (56):** phone normalisation · lead scoring & spam detection · property matching · AES-GCM encryption & tamper detection · SSRF private-IP detection (IPv4/IPv6/mapped) · URL/stage/password validators · email HTML escaping · partial-update regressions · customer-language detection, templates and voice selection · quiet hours · Hindi & Tamil dictionaries (every key present, actually translated, placeholders identical to English).

**Integration (44)** — a real server and a real Postgres database, no mocks:
- *Pages:* every dashboard and public page renders in English, Hindi and Tamil; signed-out users are redirected.
- *Security headers:* clickjacking, HSTS, nosniff; only the hosted form can be framed.
- *Auth:* lockout after 8 failures, strong passwords, password change/reset, session revocation, deactivation.
- *CSRF:* cross-site and wrong-content-type requests blocked.
- *Leads:* create/score/auto-assign, duplicate merge, spam flag, validation, stage + deal value.
- *Roles & tenant isolation:* agents see only their leads and can't use admin APIs; agency B can't read or modify agency A's data through the UI API or the REST API.
- *REST API v1:* key auth, CRUD, validation, raw key never re-displayed, revoked keys stop working.
- *Public capture:* no enumeration, per-phone and per-IP limits, honeypot, unknown agency.
- *Properties:* partial-update regression, `javascript:` URLs rejected.
- *Settings:* invalid/unknown settings rejected, phone-number hijack blocked, secrets never returned, SSRF blocked for 5 address types.
- *Partner portal:* 256-bit tokens, ownership protection.
- *Tracked links:* bots ignored.
- *Cron:* secret required.
- *Automation & AI calls:* the welcome WhatsApp in Tamil/Hindi, AI call scheduling, nurture enrolment, opted-out leads never contacted, Tamil call greeting with `ta-IN` voice, voicemail detection, retry and missed-call message scheduled, hand-off to a human when the AI is unavailable.

Run them: `npm test` (unit) · `npm run test:integration` (needs Postgres; see the script) · `npm run test:all` (everything). CI (`.github/workflows/ci.yml`) runs type-check, lint, unit tests, build, integration tests against Postgres 16, and a dependency audit on every push and pull request.

## 4. Code quality observations

- **Architecture is sound.** There is a single entry point for leads (`lib/leads.ts`), a durable Postgres job queue with retries and stuck-job recovery, and all provider calls are isolated in `lib/providers`. Tenant scoping is consistent (`organizationId` on every query; `leadScope()` for agents).
- **Graceful degradation.** Missing Twilio, SMTP or AI keys never crash automations: messages are recorded as `not_configured`, and AI-call failures hand over to a human.
- **Input validation** is done with Zod at every API boundary; stricter `.strict()` schemas for tenant settings.
- **Known limits, not bugs:**
  - The rate limiter uses fixed windows.
  - The job queue polls the database. That's fine up to roughly tens of thousands of jobs a day; move to a dedicated queue beyond that.
  - Some lists cap at 200–5,000 rows; add pagination as data grows.

## 5. Accepted risks & recommendations

1. **Prisma CLI advisories** (`effect` ReDoS, `deepmerge-ts`): these sit in the CLI's config loader and run only at build/migration time on developer-controlled files; users can't reach them. They clear with the Prisma 7 upgrade (a breaking change, so it should be planned separately). CI fails only on *critical* advisories for this reason.
2. **Account lockout can be triggered by an attacker** to block a user for 15 minutes. This is the standard trade-off; a WAF/CAPTCHA in front of login mitigates it.
3. **Agents control their own "click-to-call" phone number.** A malicious insider could direct bridged calls to a premium number. Consider admin approval of agent numbers.
4. **Missing data-subject tooling** (export or delete a customer's data on request). This is needed for GDPR / India's DPDP Act before large-scale use.
5. Before production: put the app behind a CDN/WAF, set `CLIENT_IP_HEADER` to match your host, add CAPTCHA (e.g. Turnstile) on public forms, use strong unique secrets, enable encrypted daily backups, and commission an independent penetration test.
