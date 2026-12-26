import type { Metadata } from "next";
import { appUrl } from "@/lib/settings";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { JsonLd } from "@/components/json-ld";
import { MarketingFooter, MarketingHeader } from "@/components/marketing";

// A function, so that the canonical address is read at run time. The guide itself is in English only.
export function generateMetadata(): Metadata {
  return pageMeta({ title: "Developer docs", description: "Connect PropPulse to your website or systems: website widget, REST API for leads and properties, signed webhooks and hosted pages.", path: "/docs" });
}

const SECTIONS = [
  ["start", "Before you start"],
  ["widget", "Website widget"],
  ["api", "REST API"],
  ["leads", "Leads"],
  ["properties", "Properties"],
  ["errors", "Errors"],
  ["webhooks", "Webhooks"],
  ["pages", "Hosted pages"],
] as const;

function Code({ label, children }: { label: string; children: string }) {
  return <pre tabIndex={0} role="region" aria-label={label} className="mt-4 overflow-x-auto rounded-lg bg-navy p-4 text-[13px] leading-relaxed text-white/90 dark:border dark:border-border">{children}</pre>;
}

function Section({ id, title, children }: { id: (typeof SECTIONS)[number][0]; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border py-10 first:border-0 first:pt-0">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 leading-relaxed [&>p+p]:mt-3 [&>p]:text-muted">{children}</div>
    </section>
  );
}

function Fields({ head, rows }: { head: [string, string]; rows: [string, React.ReactNode][] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-border-strong">{head.map((h) => <th key={h} scope="col" className="py-2 pr-6 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-border align-top"><td className="min-w-32 py-2.5 pr-6"><code className="[overflow-wrap:anywhere] sm:whitespace-nowrap">{k}</code></td><td className="py-2.5 text-muted">{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

const H3 = "mt-8 font-semibold";

export default function Docs() {
  const base = appUrl();
  return (
    <div className="flex min-h-screen flex-col bg-card" lang="en">
      <JsonLd nodes={[breadcrumbLd([{ name: "PropPulse", path: "/" }, { name: "Developer docs", path: "/docs" }])]} />
      <MarketingHeader />
      <div className="mx-auto grid w-full max-w-[80rem] flex-1 gap-10 px-4 py-12 md:px-8 md:py-16 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label="On this page" className="text-sm lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-sans font-semibold">On this page</h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 border-border lg:block lg:border-l">
            {SECTIONS.map(([id, title]) => <li key={id}><a href={`#${id}`} className="block py-1.5 text-muted underline-offset-4 hover:text-foreground hover:underline lg:pl-4">{title}</a></li>)}
          </ul>
        </nav>
        <main id="main" className="max-w-3xl min-w-0">
          <h1 className="text-4xl font-semibold tracking-tight text-balance">Connect PropPulse to your website and systems</h1>
          <p className="mt-4 mb-12 max-w-2xl text-lg leading-relaxed text-muted">There are three ways in: a website widget that needs no programming, a REST API, and signed webhooks.</p>

          <Section id="start" title="Before you start">
            <p>An owner or admin creates API keys and webhook endpoints in Settings, under Website and API. Your agency slug is the last part of your public listings address. The examples below use <code>YOUR_AGENCY_SLUG</code> in its place.</p>
          </Section>

          <Section id="widget" title="Website widget">
            <p>Add one script tag to your site. It shows an enquiry button that opens a short form.</p>
            <Code label="Widget code">{`<script src="${base}/widget.js" data-agency="YOUR_AGENCY_SLUG"
        data-color="#c2410c" data-title="Find your next home" async></script>`}</Code>
            <h3 className={H3}>Inside the page instead of a button</h3>
            <Code label="Inline widget code">{`<div id="enquiry"></div>
<script src="${base}/widget.js" data-agency="YOUR_AGENCY_SLUG"
        data-inline="#enquiry" async></script>`}</Code>
            <Fields head={["Attribute", "Purpose"]} rows={[
              ["data-agency", "Your agency slug. Required."],
              ["data-title", "Heading above the form."],
              ["data-color", "Button colour, as a hex value."],
              ["data-property", "A property ID, when the enquiry is about one listing."],
              ["data-inline", "CSS selector of the element that should contain the form."],
            ]} />
            <p className="mt-4">If the page address has a <code>utm_source</code> value, it is saved as the source of the lead.</p>
          </Section>

          <Section id="api" title="REST API">
            <p>Send and receive JSON. Authenticate every request with an API key in the <code>Authorization</code> header. Call the API from your server, not from a browser, so that the key stays private.</p>
            <Code label="Authorization header">{`Authorization: Bearer pp_live_...`}</Code>
          </Section>

          <Section id="leads" title="Leads">
            <h3 className={H3}>Create a lead</h3>
            <p>PropPulse checks for an existing lead with the same phone number or email, scores the lead and assigns it. Automated messages and calls start only when <code>consent</code> is <code>true</code>, so send that only for people who agreed to be contacted.</p>
            <Code label="Create a lead">{`curl -X POST ${base}/api/v1/leads \\
  -H "Authorization: Bearer $PROPPULSE_KEY" \\
  -H "Content-Type: application/json" \\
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
            <p className="mt-4">The response is <code>201</code> with <code>{`{ "data": { ... }, "duplicate": false, "spam": null }`}</code>. When the enquiry was added to an existing lead, it is <code>200</code> with <code>{`"duplicate": true`}</code>.</p>
            <h3 className={H3}>List, read and update leads</h3>
            <Code label="Lead requests">{`GET   ${base}/api/v1/leads?stage=QUALIFIED&updatedSince=2026-01-01T00:00:00Z&limit=100
GET   ${base}/api/v1/leads/{id}
PATCH ${base}/api/v1/leads/{id}

{ "stage": "CLOSED_WON", "dealValue": 9800000, "tags": ["nri"] }`}</Code>
            <p className="mt-4">A list returns up to 500 leads, newest change first. The stages are <code>NEW</code>, <code>CONTACTED</code>, <code>QUALIFIED</code>, <code>VISIT_SCHEDULED</code>, <code>VISITED</code>, <code>NEGOTIATION</code>, <code>BOOKED</code>, <code>CLOSED_WON</code> and <code>CLOSED_LOST</code>.</p>
          </Section>

          <Section id="properties" title="Properties">
            <p>Read your listings to show them on your own site, or add listings from another system. A new available property is matched to existing leads, and those who agreed to be contacted are told about it.</p>
            <Code label="Property requests">{`GET  ${base}/api/v1/properties?status=AVAILABLE
POST ${base}/api/v1/properties

{
  "title": "Skyline 3BHK",
  "listingType": "SALE",
  "propertyType": "apartment",
  "price": 12500000,
  "areaSqft": 1650,
  "bedrooms": 3,
  "locality": "Whitefield",
  "city": "Bengaluru",
  "amenities": ["Pool", "Gym"],
  "images": ["https://example.com/1.jpg"]
}`}</Code>
          </Section>

          <Section id="errors" title="Errors">
            <p>Errors are JSON in the form <code>{`{ "error": "What went wrong" }`}</code>.</p>
            <Fields head={["Status", "Meaning"]} rows={[
              ["400", <>The request is not valid. The response also has an <code>issues</code> list.</>],
              ["401", "The API key is missing or wrong."],
              ["402", "The plan limit has been reached."],
              ["404", "There is no such record in your agency."],
              ["429", "Too many requests. Wait before trying again."],
              ["500", "A fault on our side."],
            ]} />
          </Section>

          <Section id="webhooks" title="Webhooks">
            <p>PropPulse sends a POST request to your endpoint when something happens. A failed delivery is tried up to five times, with a longer wait each time. The endpoint must use https and a public address.</p>
            <Fields head={["Event", "Sent when"]} rows={[
              ["lead.created", "A new lead is saved."],
              ["lead.updated", "Details of a lead change."],
              ["lead.stage_changed", "A lead moves to another stage."],
              ["call.completed", "A call ends."],
              ["visit.scheduled", "A site visit is booked."],
              ["visit.completed", "A site visit is marked as completed."],
              ["message.received", "A customer sends a message."],
            ]} />
            <h3 className={H3}>Request</h3>
            <Code label="Webhook request">{`POST https://your-app.example/hooks/proppulse
X-PropPulse-Event: lead.created
X-PropPulse-Signature: sha256=<HMAC-SHA256 of the raw body, in hex>

{ "event": "lead.created", "data": { "id": "...", "stage": "NEW" }, "sentAt": "2026-01-01T09:30:00.000Z" }`}</Code>
            <h3 className={H3}>Check the signature</h3>
            <p>Compute the HMAC over the raw body, before parsing it, with the secret shown when you created the endpoint.</p>
            <Code label="Signature check in Node.js">{`import { createHmac, timingSafeEqual } from "node:crypto";

const expected = Buffer.from("sha256=" + createHmac("sha256", SECRET).update(rawBody).digest("hex"));
const received = Buffer.from(req.headers["x-proppulse-signature"] ?? "");
if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
  return res.status(401).end();
}`}</Code>
          </Section>

          <Section id="pages" title="Hosted pages">
            <p>These pages carry your agency name, logo and colour, and need no work on your side.</p>
            <Fields head={["Address", "Page"]} rows={[
              ["/f/YOUR_AGENCY_SLUG", <>Enquiry form. Add <code>?embed=1</code> inside an iframe, or <code>?source=site-board</code> to record where the enquiry came from.</>],
              ["/p/YOUR_AGENCY_SLUG", "Your available listings."],
              ["/p/YOUR_AGENCY_SLUG/PROPERTY_ID", "One listing, with a loan calculator and enquiry form."],
              ["/privacy/YOUR_AGENCY_SLUG", "Where customers ask for a copy of their data or its deletion."],
            ]} />
          </Section>
        </main>
      </div>
      <MarketingFooter />
    </div>
  );
}
