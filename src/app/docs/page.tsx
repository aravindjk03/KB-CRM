export const dynamic = "force-dynamic";

import Link from "next/link";
import { appUrl } from "@/lib/settings";

export const metadata = { title: "API & integration docs" };

function Code({ children }: { children: string }) {
  return <pre tabIndex={0} className="overflow-x-auto rounded-lg bg-[#1f1611] p-4 text-xs leading-relaxed text-orange-50">{children}</pre>;
}

export default function Docs() {
  const base = appUrl();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <Link href="/" className="text-sm text-brand">← PropPulse</Link>
      <h1 className="mt-2 text-3xl font-bold">Integrate PropPulse into your product</h1>
      <p className="mt-2 text-muted">Three ways in: a no-code widget, a REST API, and signed webhooks. Create API keys and webhook endpoints in <b>Settings → Website & API</b>.</p>

      <h2 className="mt-10 text-xl font-semibold">1. Website widget</h2>
      <Code>{`<script src="${base}/widget.js" data-agency="YOUR_AGENCY_SLUG"
        data-color="#c2410c" data-title="Find your dream home" async></script>

<!-- inline in a container instead of a floating button -->
<div id="enquiry"></div>
<script src="${base}/widget.js" data-agency="YOUR_AGENCY_SLUG" data-inline="#enquiry" async></script>`}</Code>
      <p className="mt-2 text-sm text-muted">UTM <code>utm_source</code> is captured automatically as the lead source.</p>

      <h2 className="mt-10 text-xl font-semibold">2. REST API</h2>
      <p className="mt-2 text-sm">Authenticate with <code>Authorization: Bearer pp_live_…</code>. All bodies are JSON.</p>
      <h3 className="mt-6 font-semibold">Create a lead</h3>
      <p className="text-sm text-muted">Deduplicates on phone/email, scores, assigns an agent, and starts the instant WhatsApp + AI call automation.</p>
      <Code>{`curl -X POST ${base}/api/v1/leads \\
  -H "Authorization: Bearer $PROPPULSE_KEY" -H "Content-Type: application/json" \\
  -d '{
    "name": "Rahul Verma",
    "phone": "+919876543210",
    "email": "rahul@example.com",
    "source": "portal:99acres",
    "intent": "buy",
    "budgetMax": 12500000,
    "locations": ["Whitefield"],
    "bedrooms": 3,
    "timeline": "1-3 months",
    "propertyId": null,
    "externalId": "99A-123456",
    "consent": true
  }'`}</Code>
      <p className="mt-2 text-sm">→ <code>201</code> <code>{`{ data: Lead, duplicate: false, spam: null }`}</code> or <code>200</code> with <code>duplicate: true</code> when merged.</p>
      <h3 className="mt-6 font-semibold">List / get / update leads</h3>
      <Code>{`GET   ${base}/api/v1/leads?stage=QUALIFIED&updatedSince=2026-01-01T00:00:00Z&limit=100
GET   ${base}/api/v1/leads/{id}
PATCH ${base}/api/v1/leads/{id}   { "stage": "CLOSED_WON", "dealValue": 9800000, "tags": ["vip"] }`}</Code>
      <p className="mt-2 text-sm text-muted">Stages: NEW, CONTACTED, QUALIFIED, VISIT_SCHEDULED, VISITED, NEGOTIATION, BOOKED, CLOSED_WON, CLOSED_LOST.</p>
      <h3 className="mt-6 font-semibold">Properties</h3>
      <Code>{`GET  ${base}/api/v1/properties?status=AVAILABLE
POST ${base}/api/v1/properties
{ "title": "Skyline 3BHK", "listingType": "SALE", "propertyType": "apartment", "price": 12500000,
  "areaSqft": 1650, "bedrooms": 3, "locality": "Whitefield", "city": "Bengaluru",
  "amenities": ["Pool","Gym"], "images": ["https://…/1.jpg"] }`}</Code>
      <p className="mt-2 text-sm text-muted">New available properties are automatically sent to matching leads on WhatsApp.</p>
      <h3 className="mt-6 font-semibold">Errors</h3>
      <p className="text-sm">JSON <code>{`{ "error": "…" }`}</code> with 400 (validation, includes <code>issues</code>), 401 (bad key), 402 (plan limit), 404, 429, 500.</p>

      <h2 className="mt-10 text-xl font-semibold">3. Webhooks</h2>
      <p className="mt-2 text-sm">Events: <code>lead.created, lead.updated, lead.stage_changed, call.completed, visit.scheduled, visit.completed, message.received</code>. Retries with exponential backoff (5 attempts).</p>
      <Code>{`POST https://your-app.com/hooks/proppulse
X-PropPulse-Event: lead.created
X-PropPulse-Signature: sha256=<hex HMAC of raw body using your endpoint secret>

{ "event": "lead.created", "data": { "id": "…", "name": "…", "stage": "NEW", … }, "sentAt": "…" }

// Verify (Node.js)
const expected = crypto.createHmac("sha256", SECRET).update(rawBody).digest("hex");
if (req.headers["x-proppulse-signature"] !== "sha256=" + expected) return res.status(401).end();`}</Code>

      <h2 className="mt-10 text-xl font-semibold">4. Hosted pages</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        <li><code>{base}/f/YOUR_SLUG</code> — lead form (add <code>?embed=1</code> for iframes, <code>?source=qr-board</code> to tag the source)</li>
        <li><code>{base}/p/YOUR_SLUG</code> — public listings, and <code>/p/YOUR_SLUG/PROPERTY_ID</code> with EMI calculator</li>
      </ul>
    </div>
  );
}
