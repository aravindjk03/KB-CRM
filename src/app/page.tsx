import Link from "next/link";
import { PLANS, billingEnabled } from "@/lib/billing";
import { currentUser } from "@/lib/auth";

const FLOW = [
  { t: "0 sec", h: "Lead registers", d: "From your website widget, Facebook/Instagram ads, portals, WhatsApp, QR codes or a walk-in." },
  { t: "10 sec", h: "Instant WhatsApp + email", d: "Welcome, brochure and a personal link to matching homes — before competitors even see the lead." },
  { t: "60 sec", h: "AI agent calls them", d: "Natural voice conversation: budget, area, timeline, loan. Books the site visit into your calendar." },
  { t: "Hot?", h: "Live transfer to your agent", d: "Ready-to-buy leads are connected to a human instantly, with the AI summary on screen." },
  { t: "No answer", h: "Smart retries + nurture", d: "Retries at the right times, then a WhatsApp/email sequence that stops the moment they book." },
];

const FEATURES = [
  ["🤖", "AI voice agent", "Outbound and inbound calls in English, Hindi and more. Qualifies, answers from your real inventory, books visits."],
  ["💬", "24×7 WhatsApp assistant", "Answers property questions, sends matching listings with tracked links, hands over to humans when needed."],
  ["🔥", "AI lead scoring", "Every lead scored 0–100 from profile, behaviour and call sentiment — with the reasons shown."],
  ["📈", "Buying-intent alerts", "Know the moment a lead opens your price sheet for the third time. “Call now” beats “follow up later”."],
  ["♻️", "Dead-lead revival", "New listing or price drop? Matching old and lost leads are re-engaged automatically."],
  ["☀️", "AI daily briefing", "Each agent starts the day with who to call, in what order, and why."],
  ["🎙️", "Voice-note → CRM", "Agents talk after a meeting; AI updates budget, area, stage and creates the follow-up tasks."],
  ["✍️", "AI listing writer", "Portal description, Instagram caption and WhatsApp blurb from the property details in one click."],
  ["🤝", "Negotiation assistant", "Fair price range and talking points from your own comparables."],
  ["📊", "Ask your data", "“Which source closed the most revenue this quarter?” — answered in plain English."],
  ["📍", "GPS site-visit check-in", "Reminders before, verified check-in during, rating & feedback after."],
  ["🏡", "Owner & partner portals", "Owners see live interest in their listing; brokers register clients with timestamped ownership."],
  ["🎁", "Referral engine", "Every happy client gets a personal link; anniversaries trigger referral and resale asks."],
  ["🏦", "EMI & loan eligibility", "Built into every public listing page to qualify buyers faster."],
  ["🛡️", "Compliance built in", "Consent capture, STOP keyword, quiet hours, do-not-contact, spam filtering, audit trail."],
  ["🏆", "Leaderboard", "Calls, visits, conversions and revenue per agent — healthy competition."],
];

export default async function Home() {
  const user = await currentUser();
  return (
    <div>
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">P</span>PropPulse</Link>
          <nav className="flex items-center gap-1 text-sm">
            <a href="#features" className="btn-ghost hidden sm:inline-flex">Features</a>
            {billingEnabled() && <a href="#pricing" className="btn-ghost hidden sm:inline-flex">Pricing</a>}
            <Link href="/docs" className="btn-ghost hidden sm:inline-flex">API</Link>
            {user ? <Link href="/app" className="btn-primary">Open CRM</Link> : <><Link href="/login" className="btn-ghost">Sign in</Link><Link href="/signup" className="btn-primary">Start free</Link></>}
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
        <p className="mx-auto mb-4 inline-block rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand">The AI-first CRM for real-estate agencies</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">Every lead called in 60 seconds. Every follow-up on autopilot.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">PropPulse captures leads from everywhere, has an AI agent call and qualify them instantly, follows up on WhatsApp, books site visits — and tells your team exactly who to call next.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary px-6 py-3 text-base">Start 14-day free trial</Link>
          <a href="#embed" className="btn-secondary px-6 py-3 text-base">Use it inside your own website</a>
        </div>
      </section>

      <section className="border-y border-border bg-card py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-semibold">What happens the moment someone registers</h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-5">
            {FLOW.map((f, i) => (
              <li key={f.h} className="card p-4">
                <div className="text-xs font-semibold text-brand">{i + 1} · {f.t}</div>
                <div className="mt-1 font-medium">{f.h}</div>
                <p className="mt-1 text-sm text-muted">{f.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-semibold">Everything an agency needs — plus what no other CRM does</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(([icon, h, d]) => (
            <div key={h} className="card p-5"><div className="text-2xl">{icon}</div><div className="mt-2 font-medium">{h}</div><p className="mt-1 text-sm text-muted">{d}</p></div>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted">Plus the essentials: pipeline board, property inventory, duplicate merging, auto-assignment by area & language, tasks, inbox, call recordings & transcripts, CSV import, roles & permissions, multi-currency.</p>
      </section>

      <section id="embed" className="border-y border-border bg-card py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 md:grid-cols-3">
          <div className="card p-6"><div className="text-sm font-semibold text-brand">Option 1</div><h3 className="mt-1 text-lg font-semibold">Subscribe & use</h3><p className="mt-2 text-sm text-muted">Sign up, connect WhatsApp and calling, and you’re live in an afternoon. We host and update everything.</p></div>
          <div className="card p-6"><div className="text-sm font-semibold text-brand">Option 2</div><h3 className="mt-1 text-lg font-semibold">Embed in your website or app</h3><p className="mt-2 text-sm text-muted">One-line widget, hosted forms, a full REST API and signed webhooks to plug PropPulse into your site, portal or ERP.</p><Link href="/docs" className="mt-3 inline-block text-sm text-brand">API docs →</Link></div>
          <div className="card p-6"><div className="text-sm font-semibold text-brand">Option 3</div><h3 className="mt-1 text-lg font-semibold">Self-host / white-label</h3><p className="mt-2 text-sm text-muted">Run it on your own servers with Docker, your own brand, your own Twilio and AI keys. Your data never leaves you.</p></div>
        </div>
      </section>

      {billingEnabled() && (
        <section id="pricing" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-semibold">Simple pricing</h2>
          <p className="mt-2 text-center text-sm text-muted">14-day free trial on every plan. Calling & WhatsApp usage billed at cost by your provider.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {PLANS.map((p, i) => (
              <div key={p.id} className={`card p-6 ${i === 1 ? "ring-2 ring-brand" : ""}`}>
                {i === 1 && <div className="mb-2 text-xs font-semibold text-brand">MOST POPULAR</div>}
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-2"><span className="text-3xl font-bold">₹{p.priceMonthly.INR.toLocaleString("en-IN")}</span><span className="text-muted">/mo</span> <span className="text-sm text-muted">· ${p.priceMonthly.USD}</span></p>
                <p className="mt-1 text-xs text-muted">{p.users >= 1000 ? "Unlimited" : p.users} users · {p.leadsPerMonth.toLocaleString()} leads/mo · {p.aiCallsPerMonth.toLocaleString()} AI calls/mo</p>
                <ul className="mt-4 space-y-1.5 text-sm">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
                <Link href="/signup" className={`mt-6 w-full ${i === 1 ? "btn-primary" : "btn-secondary"}`}>Start free trial</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="text-3xl font-semibold">Stop losing leads to slow follow-up.</h2>
        <Link href="/signup" className="btn-primary mt-6 px-6 py-3 text-base">Get started free</Link>
      </section>
      <footer className="border-t border-border py-8 text-center text-xs text-muted">© {new Date().getFullYear()} PropPulse · <Link href="/docs">API</Link></footer>
    </div>
  );
}
