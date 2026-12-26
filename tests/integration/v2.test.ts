// Integration tests for: SSO (real OIDC flow against a local mock provider), login alerts, data rights
// (export / delete / self-service OTP / legal hold), retention, offline ML automations, uptime endpoints.
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { processDueJobs } from "@/lib/jobs";
import { applyRetention } from "@/lib/privacy";
import { BASE, Client, P, addMember, newAgency, proveDomain } from "./helpers";

// ---------------------------------------------------------------- mock OIDC provider
let server: Server;
let issuer = "";
let signKey: CryptoKey;
let jwk: JWK;
const mock: { claims: Record<string, unknown>; lastTokenRequest?: URLSearchParams } = { claims: {} };

beforeAll(async () => {
  const kp = await generateKeyPair("RS256");
  signKey = kp.privateKey as CryptoKey;
  jwk = { ...(await exportJWK(kp.publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
  server = createServer(async (req, res) => {
    const url = new URL(req.url!, issuer);
    if (url.pathname === "/.well-known/openid-configuration") {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/jwks` }));
    }
    if (url.pathname === "/jwks") {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ keys: [jwk] }));
    }
    if (url.pathname === "/token" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      const form = new URLSearchParams(raw);
      mock.lastTokenRequest = form;
      if (form.get("client_secret") !== "test-secret" || !form.get("code_verifier")) {
        res.statusCode = 401;
        return res.end("{}");
      }
      const idToken = await new SignJWT({ email_verified: true, ...mock.claims })
        .setProtectedHeader({ alg: "RS256", kid: "test-key" })
        .setIssuer(issuer)
        .setAudience("test-client")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(signKey);
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ id_token: idToken, access_token: "x", token_type: "Bearer" }));
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

async function setupSso(owner: Client, domain: string, extra: Record<string, unknown> = {}) {
  expect((await owner.req("/api/settings/secrets", { method: "PATCH", body: { oidcClientSecret: "test-secret" } })).status).toBe(200);
  const save = (over: Record<string, unknown>) =>
    owner.req("/api/settings/sso", {
      method: "PATCH",
      body: { providers: ["oidc"], allowedDomains: [domain], autoProvision: true, defaultRole: "AGENT", microsoftTenantId: "", oidc: { issuer, clientId: "test-client", label: "Okta" }, ...over },
    });
  const r = await save({ ...extra, enforce: false });
  expect(r.status, r.text).toBe(200);
  await proveDomain(domain); // enforcement is only accepted for a proven domain
  if (extra.enforce) expect((await save(extra)).status).toBe(200);
}

/** Runs the browser side of the OIDC dance: start → (provider) → callback. Returns the final redirect and session cookie. */
async function ssoLogin(slug: string, claims: Record<string, unknown>) {
  const start = await fetch(`${BASE}/api/auth/sso/start?provider=oidc&org=${slug}`, { redirect: "manual" });
  const loc = new URL(start.headers.get("location")!);
  if (!loc.href.startsWith(issuer)) return { location: loc.href, session: "" };
  expect(loc.searchParams.get("code_challenge_method")).toBe("S256");
  const ssoCookie = (start.headers.getSetCookie?.() ?? []).find((c) => c.startsWith("pp_sso="))!.split(";")[0];
  mock.claims = { nonce: loc.searchParams.get("nonce"), ...claims };
  const cb = await fetch(`${BASE}/api/auth/sso/callback?code=abc&state=${loc.searchParams.get("state")}`, { redirect: "manual", headers: { Cookie: ssoCookie } });
  const session = (cb.headers.getSetCookie?.() ?? []).find((c) => c.startsWith("pp_session="))?.split(";")[0] ?? "";
  return { location: cb.headers.get("location") ?? "", session };
}

describe("uptime endpoints", () => {
  it("liveness and readiness", async () => {
    const h = await new Client().req("/api/health");
    expect(h.status).toBe(200);
    expect(h.json.status).toBe("ok");
    const r = await new Client().req("/api/ready");
    expect(r.status).toBe(200);
    expect(r.json.status).toBe("ready");
  });
});

describe("single sign-on (OIDC)", () => {
  it("auto-provisions a user from an allowed domain through a fully verified OIDC flow", async () => {
    const { c, slug } = await newAgency();
    const domain = `kb${Date.now()}.example.com`;
    await setupSso(c, domain);
    const res = await ssoLogin(slug, { sub: "okta-user-1", email: `asha@${domain}`, name: "Asha SSO" });
    expect(res.location).toBe(`${BASE}/app`);
    expect(res.session).toMatch(/^pp_session=/);
    expect(mock.lastTokenRequest?.get("code_verifier")).toBeTruthy(); // PKCE was used
    const user = await db.user.findUniqueOrThrow({ where: { email: `asha@${domain}` }, include: { identities: true } });
    expect(user.role).toBe("AGENT");
    expect(user.identities[0]).toMatchObject({ provider: "oidc", subject: `${issuer}|okta-user-1` }); // issuer-scoped
    const api = await fetch(`${BASE}/api/leads`, { headers: { Cookie: res.session } });
    expect(api.status).toBe(200);
    // second login reuses the same identity
    const again = await ssoLogin(slug, { sub: "okta-user-1", email: `asha@${domain}`, name: "Asha SSO" });
    expect(again.session).toBeTruthy();
    expect(await db.userIdentity.count({ where: { userId: user.id } })).toBe(1);
  });

  it("never signs someone into another agency's account when two IdPs reuse the same user ID (regression)", async () => {
    const A = await newAgency();
    const B = await newAgency();
    const dA = `kb${Date.now()}a.example.com`;
    const dB = `kb${Date.now()}b.example.com`;
    await setupSso(A.c, dA);
    await setupSso(B.c, dB);
    const sub = `shared-${Date.now()}`;
    const a = await ssoLogin(A.slug, { sub, email: `ravi@${dA}` });
    expect(a.session).toBeTruthy();
    const b = await ssoLogin(B.slug, { sub, email: `meena@${dB}` });
    expect(b.session).toBe("");
    expect(b.location).toContain("different%20workspace");
    expect(await db.user.count({ where: { email: `meena@${dB}` } })).toBe(0);
  });

  it("S1: one agency's IdP can't sign in as (or link to) a user of another agency", async () => {
    const A = await newAgency();
    const B = await newAgency();
    const dA = `kb${Date.now()}va.example.com`;
    await setupSso(A.c, dA);
    // the victim: an existing user of agency A
    const victim = `boss@${dA}`;
    expect((await A.c.req("/api/team", { body: { name: "Boss A", email: victim, role: "ADMIN", password: "password123" } })).status).toBe(201);
    // agency B's admin controls B's IdP and makes it assert A's email
    await setupSso(B.c, `kb${Date.now()}vb.example.com`);
    const r = await ssoLogin(B.slug, { sub: `attacker-${Date.now()}`, email: victim, name: "Attacker" });
    expect(r.session).toBe("");
    expect(r.location).toContain("different%20workspace");
    const u = await db.user.findUniqueOrThrow({ where: { email: victim }, include: { identities: true } });
    expect(u.identities).toHaveLength(0);
  });

  it("rejects emails outside the company domain, bad nonces and tampered tokens", async () => {
    const { c, slug } = await newAgency();
    const domain = `kb${Date.now()}x.example.com`;
    await setupSso(c, domain);
    const outsider = await ssoLogin(slug, { sub: "x1", email: "someone@gmail.com" });
    expect(outsider.location).toContain("/login?error=");
    expect(outsider.session).toBe("");
    // wrong nonce (replayed token)
    const start = await fetch(`${BASE}/api/auth/sso/start?provider=oidc&org=${slug}`, { redirect: "manual" });
    const loc = new URL(start.headers.get("location")!);
    const ck = (start.headers.getSetCookie?.() ?? []).find((x) => x.startsWith("pp_sso="))!.split(";")[0];
    mock.claims = { nonce: "attacker-nonce", sub: "x2", email: `bob@${domain}` };
    const cb = await fetch(`${BASE}/api/auth/sso/callback?code=abc&state=${loc.searchParams.get("state")}`, { redirect: "manual", headers: { Cookie: ck } });
    expect(cb.headers.get("location")).toContain("/login?error=");
    // state mismatch / missing cookie
    const forged = await fetch(`${BASE}/api/auth/sso/callback?code=abc&state=forged`, { redirect: "manual" });
    expect(forged.headers.get("location")).toContain("/login?error=");
  });

  it("does not auto-create accounts when provisioning is off", async () => {
    const { c, slug } = await newAgency();
    const domain = `kb${Date.now()}n.example.com`;
    await setupSso(c, domain, { autoProvision: false });
    const r = await ssoLogin(slug, { sub: "n1", email: `newbie@${domain}` });
    expect(r.location).toContain("/login?error=");
    expect(await db.user.count({ where: { email: `newbie@${domain}` } })).toBe(0);
  });

  it("enforced SSO blocks password login for staff but keeps the owner's break-glass access", async () => {
    const { c, email } = await newAgency();
    const agent = await addMember(c, "AGENT");
    await setupSso(c, `kb${Date.now()}e.example.com`, { enforce: true });
    expect((await new Client().req("/api/auth/login", { body: { email: agent.email, password: "password123" } })).status).toBe(403);
    expect((await new Client().req("/api/auth/login", { body: { email, password: "password123" } })).status).toBe(200);
  });

  it("validates SSO settings (public domains, Microsoft tenant, domain ownership)", async () => {
    const { c } = await newAgency();
    const base = { enforce: false, autoProvision: false, defaultRole: "AGENT", microsoftTenantId: "", oidc: {} };
    expect((await c.req("/api/settings/sso", { method: "PATCH", body: { ...base, providers: ["google"], allowedDomains: ["gmail.com"] } })).status).toBe(400);
    expect((await c.req("/api/settings/sso", { method: "PATCH", body: { ...base, providers: ["microsoft"], allowedDomains: [] } })).status).toBe(400);
    const d = `kb${Date.now()}own.example.com`;
    expect((await c.req("/api/settings/sso", { method: "PATCH", body: { ...base, providers: ["oidc"], allowedDomains: [d] } })).status).toBe(200);
    const other = await newAgency();
    await proveDomain(d);
    expect((await other.c.req("/api/settings/sso", { method: "PATCH", body: { ...base, providers: ["oidc"], allowedDomains: [d] } })).status).toBe(409);
  });
});

describe("login alerts", () => {
  const login = (email: string, ip: string, cookie?: string) =>
    fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE, "X-Forwarded-For": ip, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ email, password: "password123" }) });

  it("records every sign-in and queues an alert email only for a new device", async () => {
    const { email } = await newAgency(); // signup = first sign-in (never "new")
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const ip = new Client().ip;
    const first = await login(email, ip); // a browser without our device cookie → new device
    const device = first.headers.getSetCookie().find((x) => x.startsWith("pp_dev="))!.split(";")[0];
    await login(email, ip, device); // same browser again → known device
    const events = await db.loginEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    expect(events.map((e) => e.newDevice)).toEqual([false, true, false]);
    expect(events[1].ip).toBe(ip);
    expect(await db.job.count({ where: { organizationId: user.organizationId, type: "login_alert" } })).toBe(1);
    expect(await db.auditLog.count({ where: { organizationId: user.organizationId, action: "auth.login" } })).toBe(3);
  });
});

describe("customer data rights", () => {
  it("exports a customer's data as PDF or CSV (managers only), with an audit trail", async () => {
    const { c } = await newAgency();
    const lead = (await c.req("/api/leads", { body: { name: "Karthik Raja", phone: P("9840000001"), notes: "வணக்கம் — 2BHK" } })).json.lead;
    const pdf = await fetch(`${BASE}/api/leads/${lead.id}/export?format=pdf`, { headers: { Cookie: c.cookie } });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString()).toBe("%PDF");
    const csv = await fetch(`${BASE}/api/leads/${lead.id}/export?format=csv`, { headers: { Cookie: c.cookie } });
    const text = await csv.text();
    expect(text).toContain("Karthik Raja");
    expect(text).toContain("வணக்கம்");
    expect((await c.req(`/api/leads/${lead.id}/export?format=xml`)).status).toBe(400);
    const agent = await addMember(c, "AGENT");
    expect((await agent.c.req(`/api/leads/${lead.id}/export?format=csv`)).status).toBe(403);
    expect(await db.auditLog.count({ where: { targetId: lead.id, action: "privacy.export" } })).toBe(2);
  });

  it("deletes personal data but keeps anonymous deal stats; won deals go on legal hold", async () => {
    const { c } = await newAgency();
    const lead = (await c.req("/api/leads", { body: { name: "Delete Me", phone: P("9840000002"), email: `del${Date.now()}@x.com` } })).json.lead;
    await c.req(`/api/leads/${lead.id}/notes`, { body: { text: "private note" } });
    expect((await c.req(`/api/leads/${lead.id}/erase`, { body: {} })).status).toBe(400); // must confirm
    const r = await c.req(`/api/leads/${lead.id}/erase`, { body: { confirm: true } });
    expect(r.json.status).toBe("completed");
    const after = await db.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { activities: true } });
    expect(after.name).toMatch(/^Deleted customer/);
    expect(after.phoneNormalized).toBeNull();
    expect(after.email).toBeNull();
    expect(after.activities.every((a) => a.body === null)).toBe(true);
    expect(after.doNotContact).toBe(true);

    const won = (await c.req("/api/leads", { body: { name: "Bought A Flat", phone: P("9840000003") } })).json.lead;
    await c.req(`/api/leads/${won.id}`, { method: "PATCH", body: { stage: "CLOSED_WON", dealValue: 9000000 } });
    const held = await c.req(`/api/leads/${won.id}/erase`, { body: { confirm: true } });
    expect(held.json.status).toBe("on_hold");
    expect(new Date(held.json.until).getFullYear()).toBe(new Date().getFullYear() + 8);
    const w = await db.lead.findUniqueOrThrow({ where: { id: won.id } });
    expect(w.name).toBe("Bought A Flat"); // kept during the hold…
    expect(w.doNotContact).toBe(true); // …but no more marketing
  });

  it("self-service: OTP-verified export and deletion without revealing who is a customer", async () => {
    const { c, slug } = await newAgency();
    const phone = P("9840000004");
    const lead = (await c.req("/api/leads", { body: { name: "Self Service", phone } })).json.lead;
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const known = await new Client().req(`/api/public/privacy/${slug}/request`, { body: { contact: phone, type: "export" } });
    const unknown = await new Client().req(`/api/public/privacy/${slug}/request`, { body: { contact: P("9840000099"), type: "export" } });
    expect(known.json.message).toBe(unknown.json.message); // identical responses
    expect(Object.keys(known.json).sort()).toEqual(["message", "requestId"]); // the code is never returned
    // the code goes to the customer's phone; in tests we set a known one directly
    const setCode = (id: string) => db.dataRequest.update({ where: { id }, data: { otpHash: sha256(`123456:${org.id}`) } });
    await setCode(known.json.requestId);
    const bad = await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: known.json.requestId, code: "000000" } });
    expect(bad.status).toBe(400);
    const ok = await fetch(`${BASE}/api/public/privacy/${slug}/verify`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "10.250.0.1" }, body: JSON.stringify({ requestId: known.json.requestId, code: "123456", format: "csv" }) });
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("Self Service");
    // a code can't be reused
    expect((await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: known.json.requestId, code: "123456" } })).status).toBe(400);
    // unknown contact can never be verified
    await setCode(unknown.json.requestId);
    expect((await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: unknown.json.requestId, code: "123456" } })).status).toBe(400);
    // deletion
    const del = await new Client().req(`/api/public/privacy/${slug}/request`, { body: { contact: phone, type: "delete" } });
    await setCode(del.json.requestId);
    const done = await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: del.json.requestId, code: "123456" } });
    expect(done.json.status).toBe("completed");
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).anonymizedAt).not.toBeNull();
  });

  it("locks a request after 5 wrong codes", async () => {
    const { c, slug } = await newAgency();
    const phone = P("9840000005");
    await c.req("/api/leads", { body: { name: "Brute Force Target", phone } });
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const r = await new Client().req(`/api/public/privacy/${slug}/request`, { body: { contact: phone, type: "export" } });
    await db.dataRequest.update({ where: { id: r.json.requestId }, data: { otpHash: sha256(`654321:${org.id}`) } });
    for (let i = 0; i < 5; i++) await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: r.json.requestId, code: "111111" } });
    expect((await new Client().req(`/api/public/privacy/${slug}/verify`, { body: { requestId: r.json.requestId, code: "654321" } })).status).toBe(400);
  });

  it("retention: anonymises long-inactive lost leads and deletes old spam", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const lost = (await c.req("/api/leads", { body: { name: "Old Lost", phone: P("9840000006") } })).json.lead;
    await c.req(`/api/leads/${lost.id}`, { method: "PATCH", body: { stage: "CLOSED_LOST", lostReason: "price" } });
    const spam = await db.lead.create({ data: { organizationId: org.id, name: "spam", isSpam: true, createdAt: new Date(Date.now() - 40 * 86400_000) } });
    // closed 800 days ago (retention is anchored to the close date, not the last background update)
    await db.$executeRaw`UPDATE "Lead" SET "updatedAt" = now() - interval '800 days', "closedAt" = now() - interval '800 days' WHERE id = ${lost.id}`;
    const r = await applyRetention(org);
    expect(r.anonymized).toBe(1);
    expect(r.spamDeleted).toBe(1);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lost.id } })).anonymizedAt).not.toBeNull();
    expect(await db.lead.findUnique({ where: { id: spam.id } })).toBeNull();
  });
});

describe("offline smart automations", () => {
  async function inbound(slug: string, phone: string, body: string) {
    const r = await fetch(`${BASE}/api/webhooks/twilio/message`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ From: `whatsapp:+91${phone}`, To: "whatsapp:+10000000000", Body: body, MessageSid: `SM${Math.random()}` }),
    });
    expect(r.status).toBe(200);
  }

  it("A1 + A2: understands a WhatsApp reply, creates the right task and fills requirements", async () => {
    const { c, slug } = await newAgency();
    const phone = P("9850000001");
    const lead = (await c.req("/api/leads", { body: { name: "Whatsapp Person", phone } })).json.lead;
    await c.req("/api/properties", { body: { title: "Lake Flat", price: 1, locality: "Whitefield", city: "Bengaluru" } });
    await inbound(slug, phone, "Looking for 3bhk in Whitefield under 1.2 cr. Can I visit this Saturday?");
    const msg = await db.message.findFirstOrThrow({ where: { leadId: lead.id, direction: "INBOUND" } });
    expect(msg.intent).toBe("wants_visit");
    const l = await db.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(l).toMatchObject({ budgetMax: 12000000, bedrooms: 3, locations: ["Whitefield"] });
    expect(await db.task.count({ where: { leadId: lead.id, title: { contains: "site visit" } } })).toBe(1);
    // agent correction is stored as training data
    expect((await c.req(`/api/messages/${msg.id}`, { method: "PATCH", body: { intentLabel: "price_question" } })).status).toBe(200);
    expect((await db.message.findUniqueOrThrow({ where: { id: msg.id } })).intentLabel).toBe("price_question");
  });

  it("A1: 'not interested' pauses follow-ups", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const phone = P("9850000002");
    // consented lead, so the follow-ups really exist before the message arrives
    const lead = (await c.req("/api/leads", { body: { name: "Not Keen", phone, consent: true } })).json.lead;
    await db.job.updateMany({ where: { organizationId: org.id, type: "enroll_sequences", status: "PENDING" }, data: { runAt: new Date(Date.now() - 1000) } });
    await processDueJobs(50, { organizationId: org.id });
    await db.job.updateMany({ where: { payload: { path: ["leadId"], equals: lead.id }, type: "ai_call" }, data: { runAt: new Date(Date.now() + 3600_000) } });
    expect(await db.job.count({ where: { payload: { path: ["leadId"], equals: lead.id }, type: "ai_call", status: "PENDING" } })).toBeGreaterThan(0);
    expect(await db.sequenceEnrollment.count({ where: { leadId: lead.id, status: "active" } })).toBeGreaterThan(0);
    await inbound(slug, phone, "sorry, already bought a flat elsewhere, not interested");
    expect(await db.job.count({ where: { payload: { path: ["leadId"], equals: lead.id }, type: "ai_call", status: "PENDING" } })).toBe(0);
    expect(await db.sequenceEnrollment.count({ where: { leadId: lead.id, status: "active" } })).toBe(0);
  });

  it("A6: finds a duplicate entered with a different number, and merges it", async () => {
    const { c, slug } = await newAgency();
    const orgId = (await db.organization.findUniqueOrThrow({ where: { slug } })).id;
    const a = (await c.req("/api/leads", { body: { name: "Rahul Verma", phone: P("9860000001"), locations: ["Adyar"] } })).json.lead;
    const b = (await c.req("/api/leads", { body: { name: "Rahul V.", phone: P("9860000002"), locations: ["Adyar"] } })).json.lead;
    await db.job.updateMany({ where: { organizationId: orgId, type: "ml_new_lead", status: "PENDING" }, data: { runAt: new Date(Date.now() - 1000) } });
    for (let i = 0; i < 3; i++) await processDueJobs(50, { organizationId: orgId });
    const s = await db.duplicateSuggestion.findFirstOrThrow({ where: { OR: [{ leadAId: a.id, leadBId: b.id }, { leadAId: b.id, leadBId: a.id }] } });
    await c.req(`/api/leads/${b.id}/notes`, { body: { text: "note on the duplicate" } });
    expect((await c.req(`/api/duplicates/${s.id}`, { body: { action: "merge", keep: a.id } })).status).toBe(200);
    expect(await db.lead.findUnique({ where: { id: b.id } })).toBeNull();
    expect(await db.activity.count({ where: { leadId: a.id, body: "note on the duplicate" } })).toBe(1);
    expect(await db.auditLog.count({ where: { targetId: a.id, action: "lead.merge" } })).toBe(1);
  });

  it("A4 + A11: learns from the agency's own history (win chance, spam patterns)", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const mk = (i: number, data: object) => db.lead.create({ data: { organizationId: org.id, name: `Hist ${i}`, phoneNormalized: `+91${P(`hist${i}`)}`, ...data } });
    for (let i = 0; i < 30; i++) await mk(i, i % 2 ? { stage: "CLOSED_WON", budgetMax: 9000000, timeline: "immediate", heatScore: 6 } : { stage: "CLOSED_LOST", timeline: "exploring" });
    for (let i = 0; i < 12; i++) await db.lead.create({ data: { organizationId: org.id, name: `Free Crypto Prize ${i}`, email: `win${i}@promo-blast.biz`, source: "website", isSpam: true } });
    const open = (await c.req("/api/leads", { body: { name: "Open Hot", phone: P("9870000001"), budgetMax: 9000000, timeline: "immediate" } })).json.lead;
    // train through the API so the serving process holds the fresh model (as the nightly job does for the worker)
    const r = (await c.req("/api/ml/train", { body: {} })).json;
    expect(r.win).toMatchObject({ trained: true });
    expect(r.spam).toMatchObject({ trained: true });
    const scored = await db.lead.findUniqueOrThrow({ where: { id: open.id } });
    expect(scored.winProb).toBeGreaterThan(0.5);
    expect(Array.isArray(scored.winFactors)).toBe(true);
    const spammy = await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Free Crypto Prize 99", email: "winner@promo-blast.biz" } });
    expect(spammy.status).toBe(200);
    const flagged = await db.lead.findFirstOrThrow({ where: { organizationId: org.id, name: "Free Crypto Prize 99" } });
    expect(flagged.isSpam).toBe(true);
  });

  it("A9: scores no-show risk when a visit is booked", async () => {
    const { c } = await newAgency();
    const lead = (await c.req("/api/leads", { body: { name: "Visitor", phone: P("9880000001") } })).json.lead;
    const when = new Date(Date.now() + 10 * 86400_000).toISOString();
    const v = await c.req(`/api/leads/${lead.id}/visits`, { body: { scheduledAt: when } });
    const visit = await db.siteVisit.findUniqueOrThrow({ where: { id: v.json.visit.id } });
    expect(visit.noShowRisk).toBeGreaterThanOrEqual(0.3); // booked 10 days out, unconfirmed
  });

  it("managers can retrain on demand; agents cannot", async () => {
    const { c } = await newAgency();
    const r = await c.req("/api/ml/train", { body: {} });
    expect(r.status).toBe(200);
    expect(r.json.intent.examples).toBeGreaterThan(50);
    const agent = await addMember(c, "AGENT");
    expect((await agent.c.req("/api/ml/train", { body: {} })).status).toBe(403);
  });
});

describe("pagination", () => {
  it("pages long lead lists", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    await db.lead.createMany({ data: Array.from({ length: 130 }, (_, i) => ({ organizationId: org.id, name: `Bulk ${i}` })) });
    const p1 = await c.req("/app/leads");
    expect(p1.text).toContain("Page 1 of 2");
    const p2 = await c.req("/app/leads?page=2");
    expect(p2.status).toBe(200);
    expect(p2.text).toContain("Page 2 of 2");
  });
});
