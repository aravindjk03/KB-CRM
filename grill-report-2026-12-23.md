---
plugin: grill
version: 1.2.3
date: 2026-12-23
target: /home/user/kb-crm
style: Select All (Architecture + Rewrite Plan, Hard-Nosed Critique, Multi-Perspective Panel, ADR, Paranoid Mode)
addons: scale stress, hidden costs, principle violations, strangler fig, success metrics, before vs after, assumptions audit, compact & optimize
agents: recon, architecture, error-handling, security, testing, edge-cases
---

# PropPulse (KB-CRM): full review, 23 Dec 2026

**Scope:** every file under `src/`, `scripts/`, `prisma/` and `tests/`, plus the CI and deploy config. That is about 194 TypeScript files and about 14,100 lines, at commit `af4b715`.
**Method:** five specialist reviewers (architecture, error handling, security, testing, edge cases) ran in parallel after a recon pass. I checked the two most severe claims, S1 and E1, against the source myself before writing this report. All five agents finished. None timed out.

Severity labels are `[CRITICAL]` / `[HIGH]` / `[MEDIUM]` / `[LOW]` / `[GOOD]`. IDs are prefixed by source: **S** = security, **A** = architecture, **E** = error handling, **X** = edge cases, **T** = testing. Where two agents reported the same problem I merged them and kept the stronger evidence; the merged IDs are listed together.

---

## 1. Hard-Nosed Critique

### Critical flaws

| ID | Finding | Evidence | Why it matters |
|----|---------|----------|----------------|
| **S1** [CRITICAL] | Cross-workspace account takeover through custom-OIDC email linking | `src/lib/sso.ts:207-220`. `org = byEmail?.organization ?? …` replaces the workspace that started the sign-in, but the ID token was verified against the *starting* workspace's IdP (`sso.ts:139-140`). For custom OIDC, `domainVerified = email_verified !== false` (`:176-177`). | An admin of agency A points A's OIDC issuer at a Keycloak server they control and issues `email=ceo@victim.com`. The identity is linked to the victim's user in agency B, and the attacker is signed in as that user. Verified by reading the code. |
| **E1 / X8** [CRITICAL] | Sends that fail transiently are recorded and then dropped | `src/lib/messaging.ts:60-67` swallows every provider error. All callers ignore `{ok:false}` (`automation.ts:44-47,71,208,220,237,296,312`). | A 5-minute Twilio or SMTP outage permanently loses every welcome, visit reminder and AI reply sent in that window. Nobody is alerted. |
| **E2** [CRITICAL] | When secrets can't be decrypted, the tenant silently falls back to platform credentials, and the next settings save erases them | `src/lib/settings.ts:156-160` (empty `catch`, then platform env fallback), `:202-205` (`updateSecrets` re-encrypts `{}` plus the patch) | Losing a key during rotation sends the tenant's SMS and calls through the platform account and onto the platform's bill. The tenant's own keys are then destroyed. |
| **X1 / E3 / A3** [CRITICAL] | Recovery of "stuck" jobs re-runs jobs that are still running and ignores `maxAttempts` | `src/lib/jobs.ts:78-81`. There's no lease or heartbeat. `/api/cron` and the worker both run the recovery. | A `match_property` price-drop run over 5,000 leads that takes longer than 10 minutes is picked up again and re-sends WhatsApp messages to every matching lead. A job that crashes the worker loops forever. |
| **A1** [CRITICAL] | Inbound messages on the shared platform number are routed to the wrong tenant | `src/lib/inbound.ts:16-27`. The lookup is `lead.findFirst({ phoneNormalized }, orderBy updatedAt desc)` with no org scope, and it scans every org's settings JSON. | A buyer who has enquired with two agencies has their replies, and their STOP/START, applied to whichever agency touched them last. |
| **X2 / A2** [CRITICAL] | Two concurrent submissions create duplicate leads, so the buyer gets two welcomes and two AI calls | `src/lib/leads.ts:55-58,132`: find-then-create with no constraint or lock behind it | A double-tap, a Facebook webhook retry, or two web replicas produces two leads, each with its own dedupe keys. |
| **T1** [CRITICAL] | Stripe webhook and plan limits are untested | `src/app/api/webhooks/stripe/route.ts:5-31`. `BILLING_ENABLED=false` is set in `scripts/test-integration.sh:13`. | Billing state and the paywall could break and every test would still pass. |

### High

| ID | Finding | Evidence |
|----|---------|----------|
| **S2** | An agent can read and modify out-of-scope leads through the duplicate check on lead creation | `src/app/api/leads/route.ts:21-24` returns the raw `Lead` row found by an org-wide dedupe (`leads.ts:55-89`) |
| **S3** | The webhook SSRF guard can be bypassed with hex IPv4-mapped IPv6 (`[::ffff:7f00:1]`). NAT64 and 6to4 are not blocked either. | `src/lib/net.ts:17-18,35-39` |
| **E4 / X16** | No timeouts. The Anthropic client uses the SDK default of about 10 minutes, so a voice turn can outlast Twilio's 15-second webhook limit. | `src/lib/ai.ts:34`, `voice.ts:150-157,231` |
| **E5** | FAILED jobs are invisible: no notification, no UI, no metric | `src/lib/jobs.ts:66-74` |
| **E6** | The voice webhook has no error boundary, so a live caller hears "application error" | `src/app/api/webhooks/twilio/voice/[callId]/route.ts:19` |
| **E7** | STOP handling runs after side effects that can throw, and none of it is in a transaction | `src/app/api/webhooks/twilio/message/route.ts:31-42` |
| **E8** | Callers are promised a WhatsApp or a callback that never happens | `src/lib/voice.ts:220` (no message queued), `:271` (no task when the transfer goes unanswered) |
| **A4** | Inbound Twilio messages aren't idempotent (`providerId` isn't unique) and the heavy work runs inside the request | `twilio/message/route.ts:27-35`, `schema.prisma:381` |
| **A3 / X8** | One serial worker with no priorities or tenant fairness, so one tenant's blast delays everyone's speed-to-lead | `jobs.ts:42-76`, `scripts/worker.ts:18` |
| **X3** | `placeAiCall` partial failure: Twilio accepts the call, then a DB or log write throws and the retry dials the lead again | `src/lib/voice.ts:38-45` |
| **X4** | One global default country code (+91) for every tenant | `src/lib/phone.ts:2,9` |
| **X5 / S7** | Consent defaults to **true** for every channel when not supplied (CSV import, direct POSTs). Agents can reverse an opt-out. | `src/lib/leads.ts:123-126`, `api/leads/[id]/route.ts:31-35` |
| **X6** | A visit time from the AI without a timezone offset is read as UTC (5.5 hours off for IST). No business-hours or horizon check. | `src/lib/voice.ts:252` |
| **X7** | Merging into an anonymized lead brings back personal data. A merge can make a lead refer itself. Stage, deal value and legal hold are lost. | `src/lib/ml/merge.ts:10-40` |
| **X9** | A lead over the plan limit is discarded before it's saved, and the count-then-create check races | `leads.ts:92`, `billing.ts:90-100` |
| **A9** | No Deal, Commission, Document, calendar or project/unit inventory model | `prisma/schema.prisma` |
| **T2–T5** | The Facebook webhook, Twilio signature checks, outbound messaging, webhooks, AI features, import and sequences are untested | see section 9 |
| **T7 / T8** | Two tests pass even when their feature is broken | `tests/integration/v2.test.ts:321-330`, `automation.test.ts:41-49` |

### Medium and low (abridged; full detail is in the Fixing Plan)

- **Medium**
  - S4 (OIDC endpoints not SSRF-guarded, `sso.ts:38-48`)
  - S5 (SSO domain claimed without proof, no email verification at signup)
  - S6 (OTP uses `Math.random`, attempt counter races, `privacy.ts:217`, `verify/route.ts:19-23`)
  - E9/E10 (swallowed AI and OTP-email errors)
  - E11 (`analyzeCall` not atomic)
  - E12 (no config validation at boot; `APP_URL` silently defaults to localhost)
  - E13 (no request IDs)
  - E14 (no worker heartbeat in `/api/ready`)
  - A5 (circular imports between `leads`, `ml/automate`, `jobs` and `automation`)
  - A6 (missing indexes on `SiteVisit`, `Task`, `Call` and `Job`)
  - A7 (untyped settings JSON)
  - X10 (status callbacks not deduped)
  - X11 (retention keyed on `updatedAt`)
  - X12 (money stored as Int32 overflows around ₹214 cr; extraction misreads "200 m" and "50 lakh to 1 crore")
  - X13 (a failing sequence step strands the enrollment)
  - X14 (points can be farmed by toggling stage)
  - X15 (synchronous import of 5,000 rows)
  - T6, T9–T15 (partner portal, shared job queue in tests, no E2E tests, lint skips tests, no coverage, server start loop)
- **Low**
  - S8 (partner portal reveals whether a lead exists)
  - S9 (property `ownerId` not scoped to the org)
  - S10 (job handlers don't scope payload IDs to the org)
  - S11 (`TWILIO_SKIP_SIGNATURE` allowed in production)
  - S12 (forwarded-header trust)
  - E15/E16 (PII in logs, import errors with no reason)
  - A10 (the "daily" scheduler runs every hour)
  - X17 (quiet-hours rounding and the start=0/end=24 edge case)
  - X18 ("unknown" rate-limit bucket, page cap)
  - T16 (CI ordering and caching)

### What is genuinely good

- **[GOOD]** Tenancy on authenticated and API-key routes. Every `[id]` route reads through `leadScope` or `organizationId` (A8, S-GOOD).
- **[GOOD]** SSO tests use a real RS256 mock IdP and cover PKCE, nonce replay, forged state and issuers that reuse the same `sub` (T-GOOD).
- **[GOOD]** CSRF uses SameSite, an Origin check and a JSON-only content type. There's no `dangerouslySetInnerHTML`. API keys are hashed, secrets use AES-GCM with a versioned key ring, and secret comparisons are timing-safe.
- **[GOOD]** Outbound webhooks have a 10-second timeout, refuse redirects and re-check DNS. `route()` never leaks stack traces. The atomic rate limiter is correct.

### 80/20 rewrite plan

About 80% of the risk comes from three seams:
1. **Side-effect delivery.** Sending, retries and the job queue.
2. **Identity linking.** How SSO decides which workspace and user a sign-in belongs to.
3. **Inbound routing and idempotency.** How Twilio and Facebook requests reach the right tenant, once.

Fix those three seams instead of rewriting the app:
- A leased job queue using `SKIP LOCKED`, with priorities and per-message retries.
- Strict workspace pinning in SSO.
- Org-scoped, idempotent inbound handling.

### Prioritised backlog (impact × risk ÷ effort)

1. S1 SSO workspace pinning (critical, under 1 hour)
2. E1 transient-send retry outbox (critical, half a day)
3. E2 refuse to fall back or overwrite when secrets can't be decrypted (critical, 1 hour)
4. X1 leased job claims, maxAttempts enforced on recovery (critical, half a day)
5. X2 serialise lead creation per phone/email (critical, 2 hours)
6. A1 org-scoped inbound routing on the shared number (critical, 2 hours)
7. X5/S7 consent defaults to false, and only managers can change consent (high, 1 hour)
8. S2 hide out-of-scope duplicates from agents (high, 1 hour)
9. S3/S4 robust IP classification and guarded OIDC endpoints (high, 2 hours)
10. E4/E6/X16 AI timeouts and a voice error boundary (high, 2 hours)
11. E7/A4 STOP handled first, inbound messages idempotent (high, 2 hours)
12. E8/X3/X6/X10 voice promises kept, single call per attempt, timezone-correct visits, deduped callbacks (high, half a day)
13. X7 merge safety (high, 1 hour)
14. E5 surface FAILED jobs to admins (high, 2 hours)
15. T1/T3/T7/T8 billing, signature and broken-test fixes (high, half a day)

### Red flags

- `catch {}` appears in six places, and five of them hide failures customers would notice (E1, E2, E9, E10).
- Duplicate checks done as "find then create" without a database guarantee (X2, A2, A4, X10).
- Unbounded trust in model output, both for times (`new Date(decision.visitAt)`) and for money stored as Int32 (X6, X12).

### Quick wins

- **Under 1 day:** S1, E2, X5, S2, S6, S11, E8, A10, E12. All of these are done in this pass.
- **Under 1 week:** the job-queue lease, the retry outbox, inbound idempotency, the test gaps, and the Deal/Commission/Document models.

---

## 2. Architecture Review + Rewrite Plan

1. **Redesign decisions.** Keep the modular monolith and the Postgres queue. Both suit the current scale. Change three things: delivery becomes an outbox with per-item retry; jobs get leases, priorities and fairness; inbound traffic is resolved to a tenant once, idempotently.
2. **New architecture.** Web replicas (×2) → Postgres ← N workers. Each worker claims a batch with `FOR UPDATE SKIP LOCKED`, takes jobs round-robin by org, renews a lease (`lockedUntil`) while it works, and runs up to K jobs at once.
3. **Data model changes.**
   - On `Job`: `priority Int`, `lockedUntil DateTime?`, and an index on `(status, priority, runAt)`.
   - Unique `Message(organizationId, providerId)`.
   - New `Deal`, `Commission` and `Document` models.
   - `Organization.countryCode`.
   - Lead creation serialised per phone/email with an advisory lock. That avoids a risky unique-index backfill on existing data.
4. **Reliability.** Classify errors as transient or permanent. Bounded retries with backoff. Admin notifications on final failure. A worker heartbeat surfaced in `/api/ready`.
5. **Security.**
   - Pin the SSO workspace.
   - Classify addresses properly, including IPv4-mapped IPv6, NAT64 and 6to4.
   - Guard the OIDC endpoints against SSRF.
   - Use `crypto.randomInt` for OTPs, with an atomic attempt counter.
   - Consent is opt-in.
   - No bypassing webhook signatures in production.
6. **Testing.** Add tests for Stripe signatures and state, plan limits, Twilio signatures, Facebook, consent, retry, SSO cross-workspace linking, merge safety and job leasing. Rewrite the two tests that always pass.
7. **Performance.** Indexes on `SiteVisit(leadId)`, `Task(leadId)` and `Call(leadId)`. Split fan-out jobs. Concurrent workers.
8. **Developer experience.** Lint `tests/` and `scripts/`. Fail fast when the server doesn't start. Validate config at boot.
9. **Incremental migration path.** See section 6 (Strangler fig).
10. **What to keep.** The `route()` wrapper, `leadScope`, the crypto key ring, the i18n setup, the ML modules, the zero-downtime deploy, and the SSO test harness.

---

## 3. Multi-Perspective Panel

| Persona | Top 3 changes | Risk they flag |
|---|---|---|
| **Staff backend** | Job leases and SKIP LOCKED (X1); delivery outbox (E1); serialised lead creation (X2) | Raw SQL in Prisma needs integration tests |
| **Security** | SSO pinning (S1); duplicate leak (S2); SSRF classification (S3/S4) | Domain-proof (DNS TXT) changes onboarding |
| **SRE** | FAILED-job visibility (E5); AI timeouts (E4); worker heartbeat in readiness (E14) | Alert fatigue if every failure notifies |
| **Performance** | Concurrent, fair worker (A3); split blasts (X1); missing indexes (A6) | More concurrency means more Twilio rate-limit (429) responses, so retries must back off |
| **Product** | Deals, commissions and documents (A9); consent compliance (X5); keep promises made to callers (E8) | Moving the pipeline from `Lead.stage` to Deal is a larger change, so do it alongside the existing model |
| **Junior-dev advocate** | Fix the always-passing tests (T7/T8); break the import cycles (A5); lint the tests | Too many moving parts in `automation.ts` |

**Unified plan.** The panel agrees on fixing security and lost deliveries first. Where it disagreed:
- *SRE vs. Product on notifications:* notify on the **final** failure of customer-facing jobs only, deduplicated per message.
- *Product vs. Staff on Deals:* add Deal as a **separate** entity linked to a Lead, so `Lead.stage` keeps working.

---

## 4. ADRs

- **ADR-1: Lease-based job claims.**
  - *Context:* X1 and A3.
  - *Decision:* claim with `FOR UPDATE SKIP LOCKED` and set `lockedUntil` (default 5 minutes, longer per type). Recovery only touches expired leases, and marks a job FAILED once `attempts >= maxAttempts`.
  - *Alternatives:* Redis/BullMQ (a new piece of infrastructure, rejected); heartbeat only (still races).
  - *Consequences:* raw SQL in `jobs.ts`.
  - *Migration:* additive columns.
- **ADR-2: Per-message retry outbox.**
  - *Context:* E1.
  - *Decision:* a transient failure marks the `Message` as `retrying` and enqueues `resend_message` (5 attempts with exponential backoff). Consent is re-checked before each attempt. After the final failure, the lead owner is notified.
  - *Alternatives:* make the whole job throw (would resend sibling channels that already succeeded).
  - *Consequences:* a new message status.
  - *Migration:* none.
- **ADR-3: Fail closed on unreadable secrets.**
  - *Context:* E2.
  - *Decision:* throw `SecretsUnreadableError` and never fall back to platform credentials. Show a banner in Settings.
  - *Alternative:* fall back with a warning (rejected; it bills the platform).
- **ADR-4: SSO workspace pinning.**
  - *Context:* S1.
  - *Decision:* a sign-in started for workspace X can only resolve to users in X. Custom OIDC always requires a workspace.
  - *Consequence:* someone with a user in a different workspace must sign in via that workspace.
- **ADR-5: Serialised lead intake.**
  - *Context:* X2.
  - *Decision:* `pg_advisory_xact_lock(hashtext(org|phone))` and `pg_advisory_xact_lock(hashtext(org|email))` around dedupe and create.
  - *Alternative:* a partial unique index (needs dedupe of existing data first; deferred).
- **ADR-6: Tenant-scoped inbound routing.**
  - *Context:* A1.
  - *Decision:* on the shared number, route to the org that last messaged that phone. If none, use the single matching org. If it's ambiguous, fall back to the most recent outbound message and never to a plain recency guess.
- **ADR-7: Opt-in consent.**
  - *Context:* X5/S7.
  - *Decision:* `consent === true` is required. Only managers can change consent fields, and changes are written to the audit log.
- **ADR-8: Deal / Commission / Document entities.**
  - *Context:* A9.
  - *Decision:* new models linked to Lead, Property and User/Partner. Existing `Lead.dealValue` is kept.
  - *Migration:* additive; the UI is on the lead page.
- **ADR-9: Bounded external calls.**
  - *Context:* E4.
  - *Decision:* the Anthropic client times out at 60 seconds by default. The voice path uses 8 seconds with no retries. Twilio voice routes have an error boundary.

---

## 5. Paranoid Mode: Edge Case Risk Matrix

| # | Scenario | Likelihood | Impact | Risk | Component | File |
|---|----------|-----------|--------|------|-----------|------|
| 1 | Stuck-job reset re-runs a live blast; crash-looping jobs retry forever | M | H | CRITICAL | Job queue | src/lib/jobs.ts:78 |
| 2 | Concurrent submits create duplicate leads, with two welcomes and two calls | H | H | CRITICAL | Leads | src/lib/leads.ts:55 |
| 3 | Cross-workspace SSO email linking | L | H | CRITICAL | SSO | src/lib/sso.ts:210 |
| 4 | Twilio outage drops every message | H | H | CRITICAL | Messaging | src/lib/messaging.ts:60 |
| 5 | Twilio accepted the call but a DB write failed, so the lead is called twice | M | H | HIGH | Voice | src/lib/voice.ts:38 |
| 6 | Global +91 default; the AI calls the wrong country | M | H | HIGH | Phone | src/lib/phone.ts:9 |
| 7 | Consent defaults true (imports are opted in) | H | M | HIGH | Consent | src/lib/leads.ts:123 |
| 8 | AI time without an offset books a visit 5.5 hours off | M | H | HIGH | Visits | src/lib/voice.ts:252 |
| 9 | Merge into an anonymized lead brings back personal data | L | H | HIGH | Merge/Privacy | src/lib/ml/merge.ts:38 |
| 10 | One tenant's flood starves speed-to-lead; outage burns quota | H | M | HIGH | Worker | src/lib/jobs.ts:43 |
| 11 | Over-limit enquiry discarded; limit check races | M | M | HIGH | Billing | src/lib/leads.ts:92 |
| 12 | Duplicate status callbacks; retries skipped | M | M | MEDIUM | Voice | src/lib/voice.ts:338 |
| 13 | Retention and legal hold keyed on updatedAt | M | M | MEDIUM | Privacy | src/lib/privacy.ts:164 |
| 14 | Int overflow; "m" and range misparse | M | M | MEDIUM | Extract | src/lib/ml/extract.ts:25 |
| 15 | A failing sequence step strands the enrollment | M | M | MEDIUM | Sequences | src/lib/automation.ts:295 |
| 16 | Points farmed by toggling stage | M | L | MEDIUM | Stages | src/lib/leads.ts:229 |
| 17 | Import times out, partial run, can't be retried | M | M | MEDIUM | Import | src/app/api/leads/import/route.ts:9 |
| 18 | AI turn exceeds Twilio's timeout | M | M | MEDIUM | Voice | src/lib/voice.ts:150 |
| 19 | Half-hour timezone rounding; all-quiet config | L | L | LOW | Settings | src/lib/settings.ts:236 |
| 20 | "unknown" rate-limit bucket; page cap | L | L | LOW | Ratelimit/UI | src/lib/ratelimit.ts:38 |

---

## 6. Add-on pressure tests

- **Scale stress (100× traffic, team doubles).** The single serial worker breaks first (A3): 7 daily jobs per org at 00:00 UTC, multiplied by thousands of orgs. Next come `inbound.ts` loading every organization row on each inbound message (A1), then offset pagination (X18) and the `match_property` fan-out (X1). As the team doubles, the cycle through `automation.ts` (A5) becomes the main source of merge conflicts.
- **Hidden costs.**
  1. Silent message loss leads to support tickets with no logs (E1, E13).
  2. Platform credential fallback puts tenant traffic on the platform's Twilio bill (E2).
  3. Retried AI calls each count toward quota (X8).
  4. Always-passing tests give false confidence (T7, T8).
  5. With no request IDs, every incident costs hours of `grep` (E13).
- **Principle violations.**
  - *SRP:* `automation.ts` orchestrates more than 20 job types. `createLead` handles dedupe, spam, scoring, assignment and automation.
  - *Dependency inversion:* `leads` ↔ `ml/automate` import each other (A5).
  - *Least privilege:* agents can reverse opt-outs (S7), and agents could see out-of-scope duplicates (S2).
- **Strangler fig.**
  1. Put `jobs.ts` behind the same `enqueue` and `processDueJobs` API, then swap the internals for leased SKIP LOCKED.
  2. Move `sendToLead` to the outbox without changing callers.
  3. Add `Deal` alongside `Lead.stage`. New UI writes both, and reports read `Deal` once it's backfilled.
  4. Later, move settings lookups into columns one key at a time.
- **Success metrics.**
  - Speed-to-lead p95 (lead created → first outbound message) under 90 seconds.
  - Message delivery success after retries above 99.5%.
  - FAILED jobs per day per org below 1, with alerts.
  - MTTR under 30 minutes, measured from request-ID log lookup.
  - `/api/leads` p95 under 150 ms (currently 23 ms p50).
  - Escaped-defect rate measured per release.
  - Measurement: `Message.status` counts, `Job` age (oldest PENDING) in `/api/ready`, and load tests per `PERFORMANCE.md`.
- **Before vs after.**

```
BEFORE                                   AFTER
Form/Webhook → createLead (8 writes,     Form/Webhook → createLead (advisory lock per phone/email)
  races)                                    → Job rows (priority)
  → Job rows → 1 serial worker             → N workers: SKIP LOCKED + lease + per-org round robin
     → sendToLead (errors swallowed)          → sendToLead → Message(retrying) → resend_message (backoff ×5)
Twilio inbound → lead by recency                                        → final failure → notify owner
  (any tenant)                            Twilio inbound → org scoped by last outbound → idempotent on MessageSid
SSO → user by email (any workspace)       SSO → user must belong to the starting workspace
```

- **Assumptions audit.**
  1. "Providers rarely fail." False: Twilio returns 429 and 5xx. *Validate:* chaos-test with a stubbed 503.
  2. "Only one queue consumer." False: `/api/cron` plus the worker. *Validate:* a test running two concurrent `processDueJobs` calls.
  3. "Custom-IdP admins are trustworthy." Not across tenants. *Validate:* the S1 regression test.
  4. "Every tenant is in India." False for SaaS. *Validate:* org country setting.
  5. "AI times include an offset." Unverified. *Validate:* unit test parsing without an offset.
  6. "Consent was given by the form." Not for imports. *Validate:* an import test asserting no messages are sent.
- **Compact & optimize.**
  - The duplicate `secretStatus`/`updateSecrets` decrypt blocks become one `ownSecrets()`.
  - The three copies of the send-and-log code in `messaging.ts` become `deliver` and `markSent`.
  - `scheduleDailyJobs` runs hourly (A10).
  - Several handlers re-fetch the org; `load()` could be reused more widely.

---

## 7. Executive Summary

**Verdict.** PropPulse is a well-structured, carefully secured modular monolith. Tenancy on authenticated routes is good, and so are SSO, the crypto key ring and the test harness. Its weakest area is **reliability of side effects under failure and concurrency**: messages are silently dropped, the job queue double-runs, intake races, and inbound messages are routed by recency. That area also contains one **critical cross-workspace SSO takeover**. None of this needs a rewrite. All of it is fixable inside the existing seams.

**Top 3 actions.**
1. Pin SSO sign-ins to their workspace (S1). Account takeover is the worst outcome possible here, and the fix takes an hour.
2. Turn message delivery into a retrying outbox and give the job queue leases (E1, X1). Together these turn "silently lost" and "sent twice" into "delivered once".
3. Make consent opt-in and fix inbound tenant routing (X5, A1). This is about regulatory exposure (TRAI/DPDP) and leaking data between tenants.

**Confidence.**
- S1: **High** (verified line by line).
- E1, E2, X1: **High** (code paths are unambiguous).
- A1: **High** for the code path. **Medium** for real-world impact, which depends on how many tenants share the platform number.
- X4 and X6: **Medium**; they depend on the tenant mix and the model's output format.
- A9 feature priorities: **Medium**. Feedback from actual agencies would raise confidence.

**Paranoid verdict.** The scariest failure combines **X1 and E1**. During a Twilio slowdown, a price-drop blast to thousands of leads runs past 10 minutes and is re-queued while still running. It re-sends WhatsApp messages to every matching lead, some of whom may be on Do-Not-Disturb, while other tenants' welcomes are silently dropped. Nobody sees an error.

---

## Fixing Plan

### Phase 1: Critical fixes (do immediately)
- **S1.** SSO cross-workspace linking (`src/lib/sso.ts:207-220`).
  - *Fix:* reject when the resolved org ≠ the starting org. Custom OIDC requires a starting org. Add a regression test with a second mock IdP.
  - *Effort:* under 1 day.
  - *Files:* `src/lib/sso.ts`, `tests/integration/v2.test.ts`.
- **E1/X8.** Lost sends.
  - *Fix:* sort errors into transient and permanent. A transient failure marks the message `retrying` and enqueues `resend_message` (5 attempts with backoff). Re-check consent before each attempt. Notify the owner on final failure. In `matchProperty`, mark a lead `sent` only after a send succeeds or is queued for retry.
  - *Effort:* under 1 week.
  - *Files:* `src/lib/messaging.ts`, `src/lib/automation.ts`, `src/lib/jobs.ts`.
- **E2.** Unreadable secrets.
  - *Fix:* `SecretsUnreadableError`, no fallback, refuse to overwrite on save, 409 from the API, banner in Settings.
  - *Effort:* under 1 day.
  - *Files:* `src/lib/settings.ts`, `src/lib/api.ts`, `src/app/app/settings/page.tsx`, i18n.
- **X1/E3/A3.** Job queue.
  - *Fix:* `lockedUntil` lease and `priority`. Claim with SKIP LOCKED. Recover only expired leases and respect `maxAttempts`. Run jobs concurrently with a fair per-org split. Run a failure hook on FAILED.
  - *Effort:* under 1 week.
  - *Files:* `prisma/schema.prisma`, new migration, `src/lib/jobs.ts`, `scripts/worker.ts`.
- **X2/A2.** Duplicate intake.
  - *Fix:* take an advisory transaction lock per org+phone and org+email around dedupe and create. `enqueue` treats P2002 as "already exists".
  - *Effort:* under 1 day.
  - *Files:* `src/lib/leads.ts`, `src/lib/jobs.ts`.
- **A1.** Inbound routing.
  - *Fix:* on the shared number, choose the org from the most recent **outbound** message to that phone. Otherwise, when exactly one org has that lead, use it. When it's ambiguous, use the latest outbound message, or drop.
  - *Effort:* under 1 day.
  - *Files:* `src/lib/inbound.ts`.
- **T1.** Billing tests.
  - *Fix:* unit tests for `checkLimit` and `subscriptionActive`; a Stripe webhook signature test.
  - *Effort:* under 1 day.
  - *Files:* `tests/unit/v3.test.ts`, `tests/integration/v3.test.ts`.

### Phase 2: High-priority fixes (this sprint)
- **S2.**
  - *Fix:* when a duplicate is out of scope for an agent, return `{duplicate:true}` with no lead. Always return `publicLead`.
  - *Files:* `src/app/api/leads/route.ts`.
- **S3.**
  - *Fix:* normalise the IPv6 hextet form of IPv4-mapped addresses, and block NAT64, 6to4, Teredo, multicast and unspecified ranges.
  - *Files:* `src/lib/net.ts`.
- **E4/X16.**
  - *Fix:* Anthropic client timeout (60 s default). Voice calls use 8 s with no retries and a lower `maxTokens`.
  - *Files:* `src/lib/ai.ts`, `src/lib/voice.ts`.
- **E5.**
  - *Fix:* final-failure hooks (notify admins for customer-facing types). Admin "Failed jobs" list with retry.
  - *Files:* `src/lib/jobs.ts`, `src/lib/automation.ts`, `src/app/api/admin/jobs/*`, settings UI.
- **E6.**
  - *Fix:* try/catch in the voice webhook. On error: polite TwiML, a callback task, hang up.
  - *Files:* `src/app/api/webhooks/twilio/voice/[callId]/route.ts`.
- **E7/A4.**
  - *Fix:* handle STOP/START first. Skip duplicate MessageSids. Unique `(organizationId, providerId)` index.
  - *Files:* `src/app/api/webhooks/twilio/message/route.ts`, schema and migration.
- **E8.**
  - *Fix:* queue a WhatsApp when the caller is told one is coming. Create a task when a transfer goes unanswered.
  - *Files:* `src/lib/voice.ts`.
- **X3.**
  - *Fix:* never rethrow once Twilio has returned a call SID.
  - *Files:* `src/lib/voice.ts`.
- **X4.**
  - *Fix:* derive the default country code from the org's settings.
  - *Files:* `src/lib/phone.ts`, `src/lib/settings.ts`, `src/lib/leads.ts`.
- **X5/S7.**
  - *Fix:* consent is opt-in. Only managers can change consent or DNC, and changes are written to the audit log.
  - *Files:* `src/lib/leads.ts`, `src/app/api/leads/[id]/route.ts`, `src/app/api/leads/import/route.ts`.
- **X6.**
  - *Fix:* read offset-less AI times in the org timezone. Enforce 08:00–21:00 and a 90-day horizon.
  - *Files:* `src/lib/voice.ts`, `src/lib/visits.ts`.
- **X7.**
  - *Fix:* refuse merges involving anonymized or legal-hold leads. No self-referral. Keep the most advanced stage and the deal value.
  - *Files:* `src/lib/ml/merge.ts`.
- **X9.**
  - *Fix:* always store the lead. Over the limit, tag it `over_quota` and skip automation.
  - *Files:* `src/lib/leads.ts`.
- **A9.**
  - *Fix:* add Deal, Commission and Document models, APIs and lead-page UI.
  - *Files:* schema, migration, `src/app/api/deals/*`, `src/app/api/documents/*`, lead page.
- **T2–T5, T7, T8.**
  - *Fix:* Facebook signature test, Twilio signature test, consent/DNC send test, import test, and rewrites of the two always-passing tests.
  - *Files:* `tests/integration/*`.

### Phase 3: Medium-priority improvements (next sprint)
- **S4:** run `assertPublicHttpsUrl` on the issuer and every endpoint from discovery, and require `doc.issuer` to match (`src/lib/sso.ts`).
- **S5:** DNS TXT domain verification; email verification at signup (`settings/sso`, `auth/signup`).
- **S6:** `crypto.randomInt` OTPs, atomic attempt counter, normalised contact for rate limiting (`src/lib/privacy.ts`, `verify/route.ts`, `request/route.ts`).
- **E9/E10:** log swallowed AI and OTP-email errors, and record the delivery result in the audit log.
- **E11:** make `analyzeCall` idempotent with a dedupe key per call.
- **E12:** validate config at boot (`src/instrumentation.ts`, `scripts/worker.ts`).
- **E13:** request ID in `route()` errors and logs.
- **E14:** worker heartbeat and queue lag in `/api/ready`.
- **A5:** break the import cycles. **A6:** add the missing indexes. **A7:** validate settings with zod when reading.
- **X10:** dedupe status callbacks. **X11:** `closedAt` column and hold-aware retention. **X12:** clamp and BigInt money; fix the extraction ranges and units. **X13:** advance the sequence step before sending. **X14:** award points once per milestone. **X15:** background import.
- **T6, T9–T15:** partner-portal tests; org-scoped `processDueJobs` for tests; Playwright smoke tests; lint the tests; a coverage threshold; fail fast when the server doesn't start.

### Phase 4: Low-priority cleanup (when touching these files)
- `src/app/api/portal/partner/[token]/route.ts`: S8 (neutral duplicate message).
- `src/app/api/properties/*`: S9 (scope `ownerId` to the org).
- `src/lib/automation.ts`: S10 (scope payload IDs to the org).
- `src/lib/providers/twilio.ts`: S11 (ignore the skip flag in production).
- `src/lib/ratelimit.ts`, `src/lib/api.ts`: S12, X18.
- `src/lib/voice.ts`, `src/lib/jobs.ts`: E15 (PII in logs).
- `src/app/api/leads/import/route.ts`: E16 (per-row errors).
- `scripts/worker.ts`: A10 (daily, not hourly).
- `src/lib/settings.ts`: X17 (quiet-hours validation and rounding).
- `.github/workflows/ci.yml`: T16.

### Dependency graph
- E1 (resend outbox) depends on X1 (leases), so retries don't double-run.
- E5 (failure hooks) depends on X1 (one place where a job reaches FAILED).
- A4 (unique providerId) needs a migration, shared with X1's Job columns and A9's models in one additive migration.
- T1–T8 depend on their fixes landing first.

### Estimated total effort
- Phase 1: 3 days
- Phase 2: 5 days
- Phase 3: 6 days
- Phase 4: 1.5 days (opportunistic)
- **Total: about 15.5 days.** Phase 1, most of Phase 2 and the quick wins are being implemented in this pass. The status of each item is recorded in `AUDIT.md`.
