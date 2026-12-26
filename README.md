# PropPulse — AI CRM for real-estate agencies

Leads who agree to be contacted get a WhatsApp message and an AI call soon after they enquire (after 60 seconds by default, outside quiet hours). Every lead is scored, assigned and followed up. Agencies can use it as a **SaaS subscription**, **embed** it into their own website or app, or, with a written licence from Kinetic Bay (see [LICENSE](LICENSE)), **self-host / white-label** it.

## What's inside

| Area | Features |
|---|---|
| **Lead capture** | Website widget (1 line of JS), hosted form/QR page, iframe, REST API, Facebook/Instagram Lead Ads webhook, inbound WhatsApp/SMS, inbound calls, partner portal, referral links, CSV import |
| **Speed-to-lead** | Instant WhatsApp/SMS/email welcome → **AI voice call** after N seconds → hot-lead live transfer → retries on a schedule → nurture sequences. All of it respects consent and quiet hours |
| **AI (Claude)** | Voice agent (qualifies needs and books visits), 24×7 WhatsApp assistant grounded in live inventory, post-call summary/sentiment/objections, AI lead scoring, daily briefing per agent, voice-note → CRM updates, listing writer, negotiation assistant, "ask your data" analytics, personalised follow-ups |
| **Out-of-the-box ideas** | Buying-intent alerts from tracked links, dead-lead revival on new listings and price drops, GPS-verified site-visit check-in, visit feedback loop, owner/landlord live portal, broker portal with timestamped ownership and commissions, referral engine, home-anniversary triggers, EMI/loan eligibility on listings, leaderboard |
| **Deals & money** | Deals per lead (sale/rent/lease) from negotiation → token → agreement → registration → closed, payment milestones with receipt/UTR numbers and overdue reminders, agent and channel-partner commissions with approve → paid payouts, KYC/agreement/receipt document vault, private calendar feed of site visits for Google/Outlook/Apple Calendar |
| **Core CRM** | Leads, kanban pipeline, properties, duplicate merging, spam filter, auto-assignment by area/language/round-robin, tasks, inbox, calls with recordings and transcripts, site visits, roles (Owner/Admin/Manager/Agent/Telecaller), notifications |
| **Product** | Multi-tenant SaaS, 14-day trial, Stripe plans and limits, per-tenant encrypted API keys (bring your own Twilio/AI), API keys, signed outgoing webhooks, branding |

## Languages: English · हिन्दी · தமிழ்

- **Staff UI:** every screen can be switched with the EN / हि / த control in the header. The choice is saved in a cookie; the first visit follows the browser language. Strings live in `src/i18n/{en,hi,ta}.ts`, and TypeScript fails the build if any key is missing in a language.
- **Customers:** public pages and the enquiry form are translated, and the form asks for the customer's preferred language. That language then drives the welcome WhatsApp/SMS, missed-call, visit-reminder and feedback templates (`src/lib/locale.ts`). It also drives the **AI phone agent**, which uses `hi-IN` speech with the Polly.Aditi voice for Hindi and `ta-IN` with a Google Tamil voice for Tamil. The WhatsApp AI assistant replies in whatever language the customer writes in.
- "Ask your data" accepts questions in any of the three languages.

## Security, privacy & smart automations (Dec 2026)

- **Single sign-on:** Google Workspace, Microsoft 365, or any OIDC provider (Okta, Zoho, Auth0, Keycloak, OneLogin…). Auto-create staff accounts from your company domain, and optionally require SSO (the Owner keeps a password as break-glass). Both need proof that you own the domain: add the DNS TXT record shown in Settings, then choose Verify. Domains saved before December 2026 have 30 days to do this; after that, automatic accounts stop and required SSO is paused until the domain is verified. Configure it in **Settings → Security & privacy**.
- **Login alerts:** an email for every sign-in from a new device, with IP, browser and (optionally) city.
- **Customer data rights (DPDP/GDPR):** export as PDF or CSV and delete (anonymise), from the lead page or the customer's own OTP-verified page at `/privacy/<agency-slug>`. Deleting a customer also deletes their call recordings in the connected Twilio account. Won deals go on legal hold (8 years by default), then are cleaned automatically. Every action goes in the audit trail.
- **Retention and key rotation:** nightly clean-up rules per agency; zero-downtime encryption-key rotation via `ENCRYPTION_KEYS`.
- **Offline smart automations:** tiny models running on your own server, with no AI tokens:
  - **A1** understands WhatsApp replies (visit, reschedule, call me, not interested) and creates tasks or pauses follow-ups;
  - **A2** fills budget, BHK and area from messages and notes;
  - **A4** predicts each lead's win chance and why;
  - **A5** schedules call retries at the hours leads actually answer;
  - **A6** finds the same person entered twice and lets you merge;
  - **A9** flags site visits likely to be missed;
  - **A11** learns your spam patterns.

  They retrain nightly; switch them on or off in **Automations**.
- **Uptime:** two app copies behind Caddy, rolling deploys, health checks, daily backups. See [PERFORMANCE.md](PERFORMANCE.md).

## Deals, payments, documents & calendar (23 Dec 2026)

- **Deals** live on the lead page and on **Deals** in the sidebar, laid out as a board by stage. Opening a deal with a token amount creates a token + balance payment plan. Moving the deal also moves the lead: token, agreement and registration mark it *Booked*, and closing marks it *Won*.
- **Payments:** tick a milestone as received and record the receipt, cheque or UTR number. Owners get a reminder 3 days before each due date and again once it is overdue.
- **Commissions:** set a default agent percentage in **Settings → Security & privacy → Business rules**. Leads from a channel partner also get that partner's own rate. Commissions start *pending*, become *approved* when the deal closes, and a manager then marks them *paid*. A cancelled deal voids them.
- **CSV import:** up to 20,000 rows and 8 MB per file. Files over 200 rows are imported by the background worker, with progress and a download of skipped rows.
- **Call recording:** on by default for AI calls and click-to-call. The customer is told at the start of the call. Switch it off under **Automations, AI assistant**.
- **Documents:** PDF, JPG, PNG, WEBP or DOCX files up to 5 MB, attached to a lead or deal.
  - Each file's real type is checked from its contents.
  - Files always download; they never open inside the app.
  - Every upload and download is audited.
  - Files are deleted when the customer's data is erased, and they appear in the customer's data export.
  - Each agency's storage is capped by `DOCUMENT_QUOTA_MB`.
- **Calendar:** on **Deals**, choose "Add visits to my calendar" to get a private iCalendar link. Making a new link stops the old one working.
- **Consent is opt-in:** leads are contacted automatically only if they agreed to it. That means a ticked box on the form or the website widget, a consent column in a CSV import, or the customer messaging you first. A STOP reply is honoured on every channel.

## Design system: orange on white

All colours are tokens at the top of `src/app/globals.css`, so a palette change happens in one place.

| Share | Colour | Why |
| --- | --- | --- |
| 60% | Warm white `#FAF8F6` / `#FFFFFF` | Calm and spacious; lets the data stand out |
| 30% | Charcoal `#1C1917` | Authority and easy reading |
| 10% | Orange `#C2410C` (accent `#F97316`) | Energy and action: main buttons, active menu item, focus |

- Green is for success and money received, red for risk and overdue, amber for "needs attention". Orange never doubles as an alarm.
- `#C2410C` is used for text and buttons because it passes WCAG AA on white (5.18:1). The brighter `#F97316` does not, so it is decoration only.
- Agencies can still set their own brand colour in Settings. The picker warns if it is too light for white button text.
- Phones get a bottom tab bar, lead cards instead of a table, and a swipeable pipeline. Dark mode follows the device; the landing page is always light.

## Testing & audit

- `npm test`: unit tests for parsing, scoring, permissions, settings, translations, the offline models and the startup check.
- `npm run test:integration`: tests against a real server and Postgres (see `scripts/test-integration.sh`): sign-in and SSO, tenant isolation, lead capture and consent, imports, automations, deals, data export and erasure.
- `npm run test:all`: type-check, lint and both suites.
- CI runs all of it on every push (`.github/workflows/ci.yml`).
- Full code audit: [AUDIT.md](AUDIT.md).

## Security

See [SECURITY.md](SECURITY.md) for the full vulnerability assessment (13 findings, all fixed and re-tested) and `/security` in the app for the customer-facing summary.

## Quick start (local)

```bash
cp .env.example .env            # fill in at least DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY, APP_URL
npm install
npx prisma migrate deploy
npm run build && npm start      # web app on :3000
npm run worker                  # in a second terminal: background automations
```

Open `/signup`, create your agency (sample data optional), then go to **Settings → Integrations**.

## Live demo on Render (free)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/aravindjk03/KB-CRM)

`render.yaml` creates the app and its database and generates the secrets. On the free plan the app sleeps after 15 minutes without visitors (background jobs pause too) and the database expires after 30 days, so use paid plans for real customers.

## Self-host with Docker

Self-hosting needs a written licence from Kinetic Bay. See [LICENSE](LICENSE).

```bash
cp .env.example .env            # fill in secrets
docker compose up -d --build    # postgres + web + worker
```

The app and the worker check their settings when they start. A missing or placeholder `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY` or `APP_URL` stops them, with a message in the log that names the setting. Anything optional is only a warning. To check without starting: `npx tsx scripts/check-env.ts`.

To trace an error, search the logs for the reference shown on screen. It is also in the `X-Request-Id` response header.

## Connecting the channels

1. **AI**: set `ANTHROPIC_API_KEY`, or each agency pastes its own key in Settings → Integrations.
2. **Twilio** (calls, SMS, WhatsApp): set the account SID and token, plus a voice-capable number and an approved WhatsApp sender. On the number in the Twilio console:
   - Voice → *A call comes in* → `POST {APP_URL}/api/webhooks/twilio/voice/inbound`
   - Messaging (number and WhatsApp sender) → `POST {APP_URL}/api/webhooks/twilio/message`
3. **Email**: any SMTP URL plus `EMAIL_FROM`.
4. **Facebook Lead Ads**: callback `{APP_URL}/api/webhooks/facebook?org=<slug>`, field `leadgen`.
5. **Rate limits / proxies**: set `TRUSTED_PROXY_HOPS` (default 1) and `PUBLIC_LEADS_PER_HOUR` (default 60).
6. **Background jobs**: run `npm run worker`. On serverless hosts, call `GET /api/cron` every minute with `Authorization: Bearer $CRON_SECRET`.

`APP_URL` must be the public HTTPS URL, because Twilio signs webhooks against it.

## SaaS mode

Set `BILLING_ENABLED=true`, create three recurring prices in Stripe, and put their IDs in `STRIPE_PRICE_*`. Point a Stripe webhook (`customer.subscription.*`) at `{APP_URL}/api/webhooks/stripe`. Plans and limits are defined in `src/lib/billing.ts`.

## Embedding / integrating

See `/docs` in the running app: widget, REST API (`/api/v1/leads`, `/api/v1/properties`) and webhook signatures.

## Architecture

- Next.js (App Router) + TypeScript + Tailwind, PostgreSQL via Prisma.
- `src/lib/leads.ts`: the single entry point for new leads (dedupe → spam check → score → assign → automation).
- `src/lib/jobs.ts` + `src/lib/automation.ts`: durable Postgres job queue and all automation handlers.
- `src/lib/voice.ts`: AI phone agent (Twilio `<Gather>` speech loop + Claude), retries, post-call analysis.
- `src/lib/ai.ts` / `ai-features.ts`: every Claude feature (structured outputs, refusal fallbacks).
- Every table is scoped by `organizationId` (multi-tenant).

## Compliance note

Automated calls and messages are regulated (for example TRAI/DND in India, TCPA in the US, GDPR in the EU, WhatsApp Business policy). PropPulse records consent, honours STOP and do-not-contact, and enforces quiet hours. You are responsible for using approved WhatsApp templates where required and for calling only people who gave consent.
