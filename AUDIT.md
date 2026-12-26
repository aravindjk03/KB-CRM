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
4. **Data-subject tooling** (export or delete a customer's data on request) was missing at the time of this review. It was added on 19 Dec 2026 and completed on 23 Dec 2026; see the addenda.
5. Before production: put the app behind a CDN/WAF, set `CLIENT_IP_HEADER` to match your host, add CAPTCHA (e.g. Turnstile) on public forms, use strong unique secrets, enable encrypted daily backups, and commission an independent penetration test.

---

## Addendum — 19 Dec 2026: SSO, data rights, login alerts, offline automations, uptime

**New features reviewed and tested:** single sign-on (Google Workspace, Microsoft 365/Entra ID, any OIDC provider), new-device login alerts, DPDP/GDPR export (PDF/CSV) and deletion (admin and OTP-verified self-service) with legal hold, per-agency retention, encryption-key rotation, an append-only audit trail, offline ML automations (A1, A2, A4, A5, A6, A9, A11), and the zero-downtime deployment.

**Security findings in the new code (all fixed):**

| # | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| B1 | **Critical** | **Cross-workspace SSO login.** Identities were keyed by the provider's `sub` alone. Two agencies' identity providers (two Okta tenants, say) can issue the same `sub`, so a user of agency B could be signed into agency A's account. Found by the integration suite. | Identities are keyed by issuer + tenant + `sub`, and an identity can only sign into its own workspace. | `never signs someone into another agency's account when two IdPs reuse the same user ID` |
| B2 | High (prevented by design) | **Microsoft "nOAuth" email spoofing:** Microsoft's `email` claim is attacker-controllable in other tenants. | Microsoft requires the agency's pinned tenant ID; email linking and auto-provisioning are only trusted for that tenant. Google requires the verified Workspace `hd` claim. Public mail domains can't be used for company SSO; a domain can belong to only one workspace. | `validates SSO settings` |
| B3 | Medium (prevented by design) | **Self-service privacy requests** could reveal who is a customer, or be brute-forced. | Identical response whether or not data exists; the code is never returned; 6-digit codes are hashed, expire in 10 minutes, are single-use and locked after 5 attempts; per-IP and per-contact rate limits. | `self-service: OTP-verified export and deletion…`, `locks a request after 5 wrong codes` |
| B4 | Low | **CSV formula injection** in data exports. | Cells starting with `= + - @` are neutralised. | unit `privacy CSV export` |

Other protections in the new code: the SSO flow uses PKCE, a signed state cookie, a nonce, and JWKS signature, audience and issuer checks. Enforced SSO keeps the Owner's password as break-glass. Encryption-key rotation keeps old keys readable and re-encrypts with optimistic locking. Exports are manager-only, deletions admin-only, and both are audited.

**Testing now: 145 automated tests, all passing on two consecutive runs** (81 unit + 64 integration). The SSO tests run a real mock OIDC provider issuing RS256-signed ID tokens, so the complete flow is exercised. Semgrep: 0 findings. Migration safety check: passing. Load test and zero-downtime drill: see `PERFORMANCE.md`.

**Still not verified with live accounts:** a real Google, Microsoft or Okta sign-in (needs your app registrations), alert emails (needs SMTP), and city lookup (needs the MaxMind database). The code paths are covered by the mock provider and by unit tests.

## Addendum: 23 Dec 2026 — deep review ("grill") and fixes

The full review is in [grill-report-2026-12-23.md](grill-report-2026-12-23.md). It covers architecture, security, error handling, testing and edge cases.

### Fixed in this release

**Security**

| ID | Finding | Fix |
|---|---|---|
| S1 | One agency's OIDC provider could sign in as, or link to, a user of another agency | Sign-in is pinned to the workspace it started from; a regression test covers it |
| S2 | Server-side request forgery (SSRF): IPv6 spellings (IPv4-mapped, NAT64, 6to4) and DNS rebinding got past the URL check | Full IPv6 parsing; outgoing webhook requests go only to the address that was checked; OIDC endpoints are checked too |
| S3 | `TWILIO_SKIP_SIGNATURE` could switch off webhook checks in production | Honoured only when `APP_URL` is localhost |
| S4 | Privacy codes: `Math.random`, an attempt counter that two requests could race, codes reusable | Cryptographic random codes; attempts and the verified flip are atomic, so a code works once |
| S6 | Unreadable tenant secrets silently fell back to the platform's credentials | Raises an error (409), the UI shows a banner, and the secrets are never overwritten |
| S7, X5 | An agent could re-grant consent or clear Do-not-contact | Managers only, and audited |
| S8 | Partner portal revealed who owned a duplicate lead | Neutral reply |
| S9 | Property owner IDs weren't checked against the agency | Checked |

**Errors and reliability**

| ID | Finding | Fix |
|---|---|---|
| E1, E2 | A failed message send was lost | Retry outbox: 5 attempts with backoff, then the lead's owner is notified |
| E3, X1 | Job queue: two workers could run the same job, no lease, no fairness between agencies | `FOR UPDATE SKIP LOCKED` claims, renewed leases, priorities, a round-robin per agency, concurrency, failure hooks, and an admin "Failed background work" panel with retry |
| E4–E11 | AI timeouts, voice-call errors, call status reported twice, missed messages, swallowed errors, and similar | Timeouts and retries, voice fallback with a callback task, idempotent handlers, errors logged |

**Edge cases**

| ID | Finding | Fix |
|---|---|---|
| X2, X3 | Two creations of the same lead at once made duplicates | Advisory transaction lock per phone and email |
| X4 | A shared Twilio number routed inbound messages to the wrong agency | Routed by the last outbound conversation |
| X6–X10 | Sequence steps sent twice, a stage change racing another, points awarded twice, quiet hours in the wrong timezone, visits booked in the past or at night | Fixed |
| X11 | Retention and legal hold keyed on `updatedAt` | New `Lead.closedAt` column |
| X12 | Budget parser: metres read as millions, ranges, decimal commas | Fixed, with tests |
| X13, X14, X17 | Merging could restore erased personal data or lose deals; local phone numbers outside India were saved wrongly | Fixed |

**Product (A9):** deals, payment milestones, commissions, a document vault, a calendar feed, opt-in consent, and CSV import with consent and a reason for each failed row.

### Closed after the review

These were listed as open in the first version of this addendum.

| ID | What was open | How it works now | Test |
|---|---|---|---|
| S5 | An admin could declare any company domain for single sign-on | The domain must be proven with a DNS TXT record: `_proppulse.<domain>` containing `proppulse-verify=<token>`. Automatic accounts, account linking, sign-in discovery and required SSO work only for proven domains. | `SSO domain ownership` |
| E12 | Configuration was not checked at startup | `src/lib/env.ts` checks it when the web app and the worker start. Missing essentials stop the start, everything else is a warning. Messages name the variable and never print its value. | unit `backend-hardening` |
| E13 | No request IDs | Every response has `X-Request-Id`, log lines carry the same ID, and a 500 shows it as a reference the customer can quote. | `request ids` |
| X15 | Large CSV imports ran within the request | Up to 200 rows are still imported at once. Larger files (up to 20,000 rows and 8 MB) are stored in chunks and imported by the worker, with progress, a list of skipped rows, and a safe resume after a crash. One import at a time per agency. | `background CSV import` |
| A5 | Import cycles between `leads`, `jobs` and `automation` | Queueing (`src/lib/queue.ts`) is separate from running jobs (`src/lib/jobs.ts`). A test fails if a cycle returns in `src/lib`. | unit `import-cycles` |
| A7 | Settings JSON was not validated as a whole | One schema (`src/lib/settings-schema.ts`) is used when saving and when reading. A damaged value falls back to its default and is logged, and the other settings are kept. | `damaged settings` |

**Domains saved before this release** have 30 days to be proven. Until then they work as before, and admins are reminded every week. After that, automatic accounts and linking stop and required SSO is paused, so staff can still sign in with a password. If another agency proves the same domain first, it goes to that agency. A proven domain is not checked again later.

**Enquiry confirmation.** The form and the website widget used to promise a call "within minutes" in every case. They now say what will happen for that enquiry: a message, a call, both, or a person getting back. This depends on consent, connected channels, automation settings and quiet hours (`src/lib/follow-up.ts`).

**Consent in the website widget.** The widget sent `consent: true` for everyone. It now has the same unticked checkbox and privacy link as the hosted form and sends the real answer. An enquiry without consent is accepted, and nobody is called or messaged automatically.

**Erasure was incomplete.** Deleting a customer left their details in call summaries, task and timeline titles, notifications, job payloads, audit details and import files, and left recordings in Twilio. `src/lib/erase.ts` now clears all of them. Recordings are deleted in the agency's Twilio account by a job that retries. If there are no credentials, or the job gives up, the audit log says so. The retention sweep does the same for recordings past their period. `tests/integration/erasure.test.ts` fills every one of these places, erases the customer and searches every table for the name, phone and email.

**Call disclosure.** The AI greeting says that the caller is an automated assistant and, while recording is on, that the call is recorded. Click-to-call plays a recording notice to the customer before connecting. Recording can be switched off in the AI assistant settings.

**Bad input that caused a 500.** A blank logo, brochure or tour link crashed the link check. A probe of the main create and update endpoints with about 1,800 unusual requests then found more: NUL characters, half surrogate pairs, numbers above 32 bits, impossible dates and a blank "none" choice for a related record. All of them now save correctly or return 400 (`parseJson` in `src/lib/api.ts`, `src/lib/validators.ts`). Test: `tests/integration/input.test.ts`.

**Waking a sleeping free instance.** `scripts/start-single.sh` starts the Prisma CLI only when a migration is waiting, and starts the worker 15 seconds after the web app so they do not compete for the processor.

**Migration.** `20261223180000_sso_domains_lead_imports` only adds tables, so the previous version keeps running during a deployment. Acceptances of the legal documents no longer depend on the organisation row, so the evidence outlives a deleted workspace.

### Still open (accepted for now)

- Text about a customer that staff typed into another customer's record, a property, an owner or a partner is not found by erasure.
- Message logs at Twilio and copies at the email provider are not deleted by erasure.
- Facebook and Instagram lead ads are treated as consented, because the consent wording sits in the ad's own form.

### Verification

- `tsc` and `eslint` are clean.
- Unit tests: 119 passed.
- Integration tests: 73 passed, against Postgres 16 and a production build.
- `check-migrations` reports that all migrations are backward compatible.
- The new screens were checked in a real browser with no page errors.

## Addendum: orange/white redesign (23 Dec 2026)

27 screens were checked in 6 setups (162 views): phone 360px, tablet 820px and desktop 1440px in light mode, desktop in dark mode, and phone in Tamil and Hindi. The four English setups were also scanned with axe-core against WCAG 2.2 A/AA.

| Check | First pass | Final |
| --- | --- | --- |
| Views with sideways overflow | 11 | 0 |
| axe-core WCAG A/AA issues | 487 | 0 |
| Views with button text spilling out | not measured | 0 |
| JavaScript page errors | 0 | 0 |

Main fixes: form labels linked to their fields, darker status colours, visible disabled buttons, long Tamil and Hindi words no longer push cards off screen, and larger tap targets. An automated scan does not replace testing with screen-reader users.

Unit tests: 123 passed. Integration tests: 73 passed. Migration `20261223140000_orange_theme` changes the default brand colour, and moves agencies still on the old default blue; custom colours are kept.
