import { describe, expect, it, beforeAll } from "vitest";
import { BASE, Client, P, addMember, newAgency } from "./helpers";

describe("health & pages", () => {
  it("serves public pages", async () => {
    const c = new Client();
    for (const p of ["/", "/login", "/signup", "/docs", "/security", "/widget.js"]) expect((await c.req(p)).status, p).toBe(200);
  });
  it("redirects signed-out users away from the dashboard", async () => {
    const r = await new Client().req("/app");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toContain("/login");
  });
  it("renders every dashboard page for a signed-in owner (all 3 languages)", async () => {
    const { c, slug } = await newAgency(true);
    const pages = ["/app", "/app/leads", "/app/pipeline", "/app/properties", "/app/inbox", "/app/calls", "/app/visits", "/app/tasks", "/app/insights", "/app/automations", "/app/partners", "/app/settings", "/app/settings?tab=integrations", "/app/settings?tab=team", "/app/settings?tab=developers", "/app/settings?tab=billing", `/p/${slug}`, `/f/${slug}`];
    for (const lang of ["en", "hi", "ta"]) {
      for (const p of pages) {
        const r = await c.req(p, { headers: { Cookie: `${c.cookie}; pp_lang=${lang}` } });
        expect(r.status, `${lang} ${p}`).toBe(200);
      }
    }
    const ta = await c.req("/app", { headers: { Cookie: `${c.cookie}; pp_lang=ta` } });
    expect(ta.text).toContain("டாஷ்போர்டு");
    const hi = await c.req("/app/leads", { headers: { Cookie: `${c.cookie}; pp_lang=hi` } });
    expect(hi.text).toContain("लीड्स");
  });
});

describe("security headers", () => {
  it("sets anti-clickjacking and transport headers", async () => {
    const r = await new Client().req("/");
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(r.headers.get("strict-transport-security")).toContain("max-age");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-powered-by")).toBeNull();
  });
  it("lets only the hosted form be embedded", async () => {
    const { slug } = await newAgency();
    const r = await new Client().req(`/f/${slug}`);
    expect(r.headers.get("x-frame-options")).toBeNull();
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors *");
  });
});

describe("authentication", () => {
  it("rejects wrong passwords and locks the account after repeated failures", async () => {
    const { email } = await newAgency();
    const c = new Client();
    const codes: number[] = [];
    for (let i = 0; i < 10; i++) codes.push((await c.req("/api/auth/login", { body: { email, password: "wrong-pass1" } })).status);
    expect(codes.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(codes.slice(8)).toEqual([429, 429]);
    // even the right password is refused while locked
    expect((await new Client().req("/api/auth/login", { body: { email, password: "password123" } })).status).toBe(429);
  });
  it("enforces strong passwords at signup", async () => {
    const r = await new Client().req("/api/auth/signup", { body: { agencyName: "Weak Co", name: "W", email: `weak${Date.now()}@t.dev`, password: "password", acceptTerms: true } });
    expect(r.status).toBe(400);
  });
  it("changing password signs out other sessions", async () => {
    const { c, email } = await newAgency();
    const other = new Client();
    await other.req("/api/auth/login", { body: { email, password: "password123" } });
    expect((await other.req("/api/leads")).status).toBe(200);
    const r = await c.req("/api/auth/password", { body: { current: "password123", next: "newpass456" } });
    expect(r.status).toBe(200);
    expect((await other.req("/api/leads")).status).toBe(401); // old session revoked
    expect((await c.req("/api/leads")).status).toBe(200); // this session re-issued
    expect((await new Client().req("/api/auth/login", { body: { email, password: "newpass456" } })).status).toBe(200);
  });
  it("rejects wrong current password on change", async () => {
    const { c } = await newAgency();
    expect((await c.req("/api/auth/password", { body: { current: "nope", next: "newpass456" } })).status).toBe(400);
  });
  it("deactivating a member kills their session immediately", async () => {
    const { c } = await newAgency();
    const agent = await addMember(c, "AGENT");
    expect((await agent.c.req("/api/leads")).status).toBe(200);
    expect((await c.req(`/api/team/${agent.id}`, { method: "PATCH", body: { active: false } })).status).toBe(200);
    expect((await agent.c.req("/api/leads")).status).toBe(401);
  });
  it("admin can reset a member's password", async () => {
    const { c } = await newAgency();
    const agent = await addMember(c, "AGENT");
    expect((await c.req(`/api/team/${agent.id}/password`, { body: { password: "temp12345" } })).status).toBe(200);
    expect((await agent.c.req("/api/leads")).status).toBe(401);
    expect((await new Client().req("/api/auth/login", { body: { email: agent.email, password: "temp12345" } })).status).toBe(200);
  });
});

describe("CSRF defences", () => {
  it("blocks cross-site and non-JSON mutations", async () => {
    const { c } = await newAgency();
    expect((await c.req("/api/tasks", { body: { title: "x" }, headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await c.req("/api/tasks", { body: JSON.stringify({ title: "x" }), headers: { "Content-Type": "text/plain" } })).status).toBe(415);
    expect((await c.req("/api/auth/logout", { method: "POST", headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await c.req("/api/tasks", { body: { title: "legit" } })).status).toBe(201);
  });
});

describe("leads", () => {
  let c: Client;
  beforeAll(async () => ({ c } = await newAgency()));

  it("creates, scores and auto-assigns a lead", async () => {
    const r = await c.req("/api/leads", { body: { name: "Kiran Shah", phone: P("9812345678"), email: "kiran@example.com", source: "walkin", budgetMax: 13000000, locations: ["Whitefield"], timeline: "immediate" } });
    expect(r.status).toBe(201);
    expect(r.json.lead.phoneNormalized).toBe(`+91${P("9812345678")}`);
    expect(r.json.lead.score).toBeGreaterThan(60);
    expect(r.json.lead.assignedToId).toBeTruthy();
  });
  it("merges duplicates by phone instead of creating a second lead", async () => {
    const r = await c.req("/api/leads", { body: { name: "K. Shah", phone: `+91 ${P("9812345678").slice(0, 5)} ${P("9812345678").slice(5)}`, source: "facebook" } });
    expect(r.status).toBe(200);
    expect(r.json.duplicate).toBe(true);
    const list = await c.req(`/api/leads?q=${P("9812345678")}`);
    expect(list.json.leads).toHaveLength(1);
  });
  it("flags spam and does not contact it", async () => {
    const r = await c.req("/api/leads", { body: { name: "test test", email: "x@mailinator.com" } });
    expect(r.json.spam).toBeTruthy();
  });
  it("validates input", async () => {
    expect((await c.req("/api/leads", { body: { phone: "1" } })).status).toBe(400);
    expect((await c.req("/api/leads?stage=BOGUS")).status).toBe(200);
  });
  it("moves stages and records the deal value", async () => {
    const { json } = await c.req("/api/leads", { body: { name: "Stage Person", phone: P("9800000001") } });
    const r = await c.req(`/api/leads/${json.lead.id}`, { method: "PATCH", body: { stage: "CLOSED_WON", dealValue: 9000000 } });
    expect(r.json.lead.stage).toBe("CLOSED_WON");
    expect(r.json.lead.dealValue).toBe(9000000);
  });
});

describe("roles & tenant isolation", () => {
  it("agents only see their own or unassigned leads and can't use admin APIs", async () => {
    const { c: owner } = await newAgency();
    const a1 = await addMember(owner, "AGENT", ["Whitefield"]);
    const a2 = await addMember(owner, "AGENT", ["Adyar"]);
    const lead = await owner.req("/api/leads", { body: { name: "Routed Lead", phone: P("9811100001"), locations: ["Whitefield"] } });
    expect(lead.json.lead.assignedToId).toBe(a1.id); // area-based routing
    const id = lead.json.lead.id;
    expect((await a1.c.req(`/api/leads/${id}`)).status).toBe(200);
    expect((await a2.c.req(`/api/leads/${id}`)).status).toBe(404);
    expect((await a2.c.req(`/api/leads/${id}`, { method: "PATCH", body: { stage: "CLOSED_LOST" } })).status).toBe(404);
    expect((await a1.c.req(`/api/leads/${id}`, { method: "DELETE" })).status).toBe(403);
    expect((await a1.c.req("/api/settings", { method: "PATCH", body: { name: "Hacked" } })).status).toBe(403);
    expect((await a1.c.req("/api/apikeys", { body: { name: "x" } })).status).toBe(403);
    expect((await a1.c.req(`/api/leads/${id}`, { method: "PATCH", body: { assignedToId: a1.id } })).status).toBe(403);
  });
  it("one agency can never read or change another agency's data", async () => {
    const A = await newAgency();
    const B = await newAgency();
    const lead = await A.c.req("/api/leads", { body: { name: "Private Lead", phone: P("9822200001") } });
    const id = lead.json.lead.id;
    expect((await B.c.req(`/api/leads/${id}`)).status).toBe(404);
    expect((await B.c.req(`/api/leads/${id}`, { method: "PATCH", body: { name: "x" } })).status).toBe(404);
    expect((await B.c.req(`/api/leads/${id}/notes`, { body: { text: "x" } })).status).toBe(404);
    const keyB = (await B.c.req("/api/apikeys", { body: { name: "B" } })).json.key;
    expect((await new Client().req(`/api/v1/leads/${id}`, { headers: { Authorization: `Bearer ${keyB}` } })).status).toBe(404);
    const listB = await new Client().req("/api/v1/leads", { headers: { Authorization: `Bearer ${keyB}` } });
    expect(listB.json.data.find((l: { id: string }) => l.id === id)).toBeUndefined();
  });
});

describe("REST API v1", () => {
  it("authenticates with API keys and supports create/list/get/patch", async () => {
    const { c } = await newAgency();
    const key = (await c.req("/api/apikeys", { body: { name: "Website" } })).json.key as string;
    expect(key).toMatch(/^pp_live_/);
    const api = new Client();
    const auth = { Authorization: `Bearer ${key}` };
    expect((await api.req("/api/v1/leads", { headers: { Authorization: "Bearer nope" } })).status).toBe(401);
    const created = await api.req("/api/v1/leads", { body: { name: "Portal Lead", phone: P("9833300001"), source: "portal:99acres" }, headers: auth });
    expect(created.status).toBe(201);
    const id = created.json.data.id;
    expect((await api.req(`/api/v1/leads/${id}`, { headers: auth })).json.data.source).toBe("portal:99acres");
    expect((await api.req(`/api/v1/leads/${id}`, { method: "PATCH", body: { stage: "QUALIFIED" }, headers: auth })).json.data.stage).toBe("QUALIFIED");
    expect((await api.req("/api/v1/leads?stage=QUALIFIED", { headers: auth })).json.data).toHaveLength(1);
    expect((await api.req("/api/v1/leads", { body: { phone: "1" }, headers: auth })).status).toBe(400);
    const keys = await c.req("/app/settings?tab=developers");
    expect(keys.text).not.toContain(key); // raw key is never shown again
  });
  it("revoked keys stop working", async () => {
    const { c } = await newAgency();
    const k = (await c.req("/api/apikeys", { body: { name: "Temp" } })).json;
    await c.req(`/api/apikeys/${k.id}`, { method: "DELETE" });
    expect((await new Client().req("/api/v1/leads", { headers: { Authorization: `Bearer ${k.key}` } })).status).toBe(401);
  });
});

describe("public lead capture", () => {
  it("accepts enquiries without revealing whether the person already exists", async () => {
    const { slug } = await newAgency();
    const body = { name: "Meera", phone: P("9844400001"), consent: true, language: "ta" };
    const r1 = await new Client().req(`/api/public/leads/${slug}`, { body });
    const r2 = await new Client().req(`/api/public/leads/${slug}`, { body });
    expect(r1.json).toEqual({ ok: true, followUp: { next: "person" } }); // nothing is connected in this agency
    expect(r2.json).toEqual(r1.json);
  });
  it("limits submissions per phone number (anti call-bombing)", async () => {
    const { slug } = await newAgency();
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Victim", phone: P("9855500001") } })).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });
  it("limits submissions per IP", async () => {
    const { slug } = await newAgency();
    const c = new Client();
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await c.req(`/api/public/leads/${slug}`, { body: { name: `P ${i}`, phone: P(`98666000${10 + i}`) } })).status);
    expect(codes.filter((s) => s === 200)).toHaveLength(5);
    expect(codes.slice(5)).toEqual([429, 429]);
  });
  it("silently drops honeypot submissions", async () => {
    const { c, slug } = await newAgency();
    await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Bot", phone: P("9877700001"), website: "http://spam" } });
    expect((await c.req(`/api/leads?q=${P("9877700001")}`)).json.leads).toHaveLength(0);
  });
  it("returns 404 for unknown agencies", async () => {
    expect((await new Client().req("/api/public/leads/does-not-exist", { body: { name: "X", phone: P("9800000000") } })).status).toBe(404);
  });
});

describe("properties", () => {
  it("partial updates keep photos, status and listing type (data-loss regression)", async () => {
    const { c } = await newAgency();
    const created = await c.req("/api/properties", {
      body: { title: "Lake Flat", listingType: "RENT", status: "ON_HOLD", price: 40000, locality: "Bellandur", city: "Bengaluru", amenities: ["Pool"], images: ["https://example.com/1.jpg"] },
    });
    expect(created.status).toBe(201);
    const id = created.json.property.id;
    const r = await c.req(`/api/properties/${id}`, { method: "PATCH", body: { price: 35000 } });
    expect(r.json.property).toMatchObject({ price: 35000, previousPrice: 40000, listingType: "RENT", status: "ON_HOLD", amenities: ["Pool"], images: ["https://example.com/1.jpg"] });
  });
  it("rejects javascript: and other non-http URLs", async () => {
    const { c } = await newAgency();
    const r = await c.req("/api/properties", { body: { title: "X", price: 1, locality: "A", city: "B", tourUrl: "javascript:alert(1)" } });
    expect(r.status).toBe(400);
  });
});

describe("settings & integrations hardening", () => {
  it("rejects invalid or unknown settings", async () => {
    const { c } = await newAgency();
    expect((await c.req("/api/settings", { method: "PATCH", body: { settings: { automation: { aiCallDelaySeconds: -5 } } } })).status).toBe(400);
    expect((await c.req("/api/settings", { method: "PATCH", body: { settings: { evil: { x: 1 } } } })).status).toBe(400);
    expect((await c.req("/api/settings", { method: "PATCH", body: { timezone: "Mars/Olympus" } })).status).toBe(400);
    expect((await c.req("/api/settings", { method: "PATCH", body: { settings: { automation: { aiCallDelaySeconds: 30 } } } })).status).toBe(200);
  });
  it("won't let an agency claim a phone number it doesn't own", async () => {
    const { c } = await newAgency();
    const r = await c.req("/api/settings", { method: "PATCH", body: { settings: { channels: { twilioPhoneNumber: "+14155559999" } } } });
    expect(r.status).toBe(400);
  });
  it("never returns stored secrets", async () => {
    const { c } = await newAgency();
    const r = await c.req("/api/settings/secrets", { method: "PATCH", body: { anthropicApiKey: "sk-ant-super-secret-value" } });
    expect(r.status).toBe(200);
    expect(r.text).not.toContain("super-secret");
    expect(r.json.status.anthropicApiKey).toBe(true);
    expect((await c.req("/app/settings?tab=integrations")).text).not.toContain("super-secret");
  });
  it.each(["https://169.254.169.254/latest", "https://127.0.0.1/x", "https://localhost/x", "http://example.com/hook", "https://10.0.0.5/x"])(
    "blocks webhook to %s (SSRF)",
    async (url) => {
      const { c } = await newAgency();
      expect((await c.req("/api/webhook-endpoints", { body: { url } })).status).toBe(400);
    },
  );
});

describe("partner portal", () => {
  it("registers clients under the partner and protects existing clients", async () => {
    const { c } = await newAgency();
    await c.req("/api/partners", { body: { name: "Broker", commissionPct: 1.5 } });
    const html = (await c.req("/app/partners")).text;
    const token = html.match(/\/portal\/partner\/([a-f0-9]{64})/)?.[1];
    expect(token).toBeTruthy(); // 256-bit random token
    await c.req("/api/leads", { body: { name: "Existing Client", phone: P("9888800001") } });
    const p = new Client();
    expect((await p.req(`/api/portal/partner/${token}`, { body: { name: "New Client", phone: P("9888800002") } })).json.duplicate).toBe(false);
    // someone else's client: neutral answer, no "already registered" leak
    const dup = (await p.req(`/api/portal/partner/${token}`, { body: { name: "Dup", phone: P("9888800001") } })).json;
    expect(dup.duplicate).toBe(false);
    expect(dup.message).not.toMatch(/already/i);
    // their own client: told so
    expect((await p.req(`/api/portal/partner/${token}`, { body: { name: "New Client", phone: P("9888800002") } })).json.duplicate).toBe(true);
    expect((await p.req(`/api/portal/partner/${"0".repeat(64)}`, { body: { name: "X", phone: P("9888800003") } })).status).toBe(404);
  });
});

describe("tracked links", () => {
  it("counts human opens but ignores link-preview bots", async () => {
    const { c } = await newAgency();
    const lead = (await c.req("/api/leads", { body: { name: "Tracked", phone: P("9899900001") } })).json.lead;
    const prop = (await c.req("/api/properties", { body: { title: "Plot 7", price: 1, locality: "A", city: "B" } })).json.property;
    const url = (await c.req(`/api/properties/${prop.id}/share`, { body: { leadId: lead.id, send: false } })).json.url as string;
    const path = new URL(url).pathname;
    const bot = await new Client().req(path, { headers: { "User-Agent": "WhatsApp/2.23.20 A" } });
    expect(bot.status).toBe(302);
    await new Client().req(path, { headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" } });
    const page = await c.req(`/app/leads/${lead.id}`);
    expect(page.text).toMatch(/Opened property: Plot 7 \(1×\)/);
    expect(page.text).not.toMatch(/\(2×\)/);
  });
});

describe("cron endpoint", () => {
  it("requires the secret", async () => {
    expect((await new Client().req("/api/cron")).status).toBe(401);
    expect((await new Client().req("/api/cron", { headers: { Authorization: "Bearer wrong" } })).status).toBe(401);
  });
});

export { BASE };
