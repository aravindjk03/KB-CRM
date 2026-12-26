// Request ids, background CSV imports, tolerant settings, SSO domain proof and the honest enquiry confirmation.
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { processDueJobs } from "@/lib/jobs";
import { runImportSlice, startImport } from "@/lib/lead-import";
import { txtRecord, verifyDomain, workspaceForDomain } from "@/lib/sso-domains";
import { BASE, Client, P, addMember, newAgency, proveDomain } from "./helpers";

const orgOf = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email }, include: { organization: true } })).organization;

describe("request ids", () => {
  it("answers with an id, keeps the caller's if it is sane, and still sends signed-out visitors to the login page", async () => {
    const c = new Client();
    const own = await c.req("/api/leads", { headers: { "X-Request-Id": "caller-id-12345" } });
    expect(own.headers.get("x-request-id")).toBe("caller-id-12345");
    const replaced = await c.req("/api/leads", { headers: { "X-Request-Id": "<script>alert(1)</script>" } });
    expect(replaced.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    const page = await c.req("/app/leads");
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toContain("/login");
    expect(page.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("background CSV import", () => {
  const rows = (n: number, tag: string) => Array.from({ length: n }, (_, i) => ({ name: `Bulk ${i}`, email: `bulk${i}.${tag}@example.com`, consent: i % 2 ? "yes" : "" }));
  async function drain(organizationId: string) {
    for (let i = 0; i < 20; i++) if ((await processDueJobs(50, { organizationId })) === 0) return;
  }

  it("runs a large file in the background, reports progress and errors, and is private to the agency", async () => {
    const { c, email } = await newAgency();
    const org = await orgOf(email);
    const agent = await addMember(c, "AGENT");
    const tag = `t${Date.now()}`;
    const file: Record<string, string>[] = [...rows(300, tag), { name: "Twin", email: `bulk0.${tag}@example.com` }, { name: "=No contact" }];
    const r = await c.req("/api/leads/import", { body: { rows: file } });
    expect(r.status, r.text).toBe(202);
    expect(r.json).toMatchObject({ background: true, import: { status: "queued", total: 302, processed: 0 } });
    const id = r.json.import.id as string;
    expect((await c.req("/api/leads/import")).json.import.id).toBe(id); // found again after a reload
    expect((await c.req("/api/leads/import", { body: { rows: rows(201, `x${tag}`) } })).status).toBe(409); // one at a time

    await drain(org.id);
    const done = (await c.req(`/api/leads/import/${id}`)).json.import;
    expect(done).toMatchObject({ status: "done", total: 302, processed: 302, created: 300, duplicates: 1, failed: 1 });
    expect(done.errors).toEqual([{ row: 303, error: "needs a phone or email" }]);
    expect((await c.req("/api/leads/import")).json.import).toBeNull();
    expect(await db.lead.count({ where: { organizationId: org.id, email: { endsWith: `${tag}@example.com` } } })).toBe(300);
    expect(await db.lead.count({ where: { organizationId: org.id, consentWhatsapp: true } })).toBe(150);
    expect(await db.message.count({ where: { organizationId: org.id } })).toBe(0); // imports never message anyone
    expect(await db.leadImportChunk.count({ where: { importId: id } })).toBe(0); // the uploaded rows are gone
    // one summary each for the importer and the agent, not a notification per lead, although these names all look alike
    const notes = await db.notification.findMany({ where: { organizationId: org.id, title: { contains: "mport" } } });
    expect(notes.map((n) => n.title).sort()).toEqual(["Imported leads assigned to you", "Lead import finished"]);
    expect(notes.find((n) => n.userId === agent.id)?.body).toContain("300 new leads");
    expect(await db.notification.count({ where: { organizationId: org.id, title: { startsWith: "New lead" } } })).toBe(0);

    const csv = await c.req(`/api/leads/import/${id}?format=csv`);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.text).toContain("needs a phone or email");
    const other = await newAgency();
    expect((await other.c.req(`/api/leads/import/${id}`)).status).toBe(404);
    expect((await agent.c.req(`/api/leads/import/${id}`)).status).toBe(403);
  });

  it("resumes where it stopped and saves each row once, even with two workers on it", async () => {
    const { email } = await newAgency();
    const org = await orgOf(email);
    const owner = await db.user.findUniqueOrThrow({ where: { email } });
    const imp = await startImport(org.id, owner.id, rows(260, `r${Date.now()}`), false);
    await runImportSlice(org.id, imp.id, 0); // no time left after the first row
    const paused = await db.leadImport.findUniqueOrThrow({ where: { id: imp.id } });
    expect(paused).toMatchObject({ status: "running", nextRow: 1, created: 1 });
    await Promise.all([runImportSlice(org.id, imp.id, 60_000), runImportSlice(org.id, imp.id, 60_000)]);
    await drain(org.id);
    expect(await db.leadImport.findUniqueOrThrow({ where: { id: imp.id } })).toMatchObject({ status: "done", nextRow: 260, created: 260, duplicates: 0, failed: 0 });
    expect(await db.lead.count({ where: { organizationId: org.id } })).toBe(260);
    expect(await db.notification.count({ where: { organizationId: org.id, title: "Lead import finished" } })).toBe(1);
  });

  it("refuses a file that is too big", async () => {
    const { c } = await newAgency();
    expect((await c.req("/api/leads/import", { body: { rows: Array.from({ length: 20_001 }, () => ({ name: "x" })) } })).status).toBe(413);
  });
});

describe("agency settings", () => {
  it("keeps working when the stored document is damaged, and refuses to save a bad one", async () => {
    const { c, email } = await newAgency();
    const org = await orgOf(email);
    await db.organization.update({ where: { id: org.id }, data: { settings: { automation: { quietHoursStart: "late" }, ai: [], unknown: 1 } } });
    expect((await c.req("/api/leads", { body: { name: "Still works", phone: P("9810000001") } })).status).toBe(201);
    expect((await c.req("/api/settings", { method: "PATCH", body: { settings: { automation: { quietHoursStart: 99 } } } })).status).toBe(400);
  });
});

describe("SSO domain ownership", () => {
  const sso = { enforce: false, providers: ["google"], autoProvision: true, defaultRole: "AGENT", microsoftTenantId: "", oidc: {} };

  it("an unproven domain does nothing; proof switches it on, for one workspace only", async () => {
    const [a, b] = [await newAgency(), await newAgency()];
    const [orgA, orgB] = [await orgOf(a.email), await orgOf(b.email)];
    const domain = `proof${Date.now()}.example.com`;
    const save = (c: Client, over = {}) => c.req("/api/settings/sso", { method: "PATCH", body: { ...sso, allowedDomains: [domain], ...over } });
    expect((await save(a.c)).status).toBe(200);
    expect((await save(b.c)).status).toBe(200); // both may ask, only the owner can prove it
    expect(await workspaceForDomain(domain)).toBeNull();
    expect((await save(a.c, { enforce: true })).status).toBe(400);

    const listed = (await a.c.req("/api/settings/sso/domains")).json.domains;
    expect(listed).toMatchObject([{ domain, status: "pending", record: { name: `_proppulse.${domain}` } }]);
    const rowA = await db.ssoDomain.findFirstOrThrow({ where: { organizationId: orgA.id, domain } });
    const rowB = await db.ssoDomain.findFirstOrThrow({ where: { organizationId: orgB.id, domain } });
    expect(rowA.token).not.toBe(rowB.token);

    expect(await verifyDomain(orgA.id, domain, async () => [[txtRecord(rowB).value]])).toEqual({ verified: false, reason: "not_found" });
    expect(await verifyDomain(orgA.id, domain, async () => { throw new Error("SERVFAIL"); })).toEqual({ verified: false, reason: "dns_error" });
    expect(await verifyDomain(orgA.id, domain, async () => [[txtRecord(rowA).value]])).toEqual({ verified: true });
    expect(await workspaceForDomain(domain)).toBe(orgA.id);
    await expect(verifyDomain(orgB.id, domain, async () => [[txtRecord(rowB).value]])).rejects.toMatchObject({ status: 409 });
    expect((await save(a.c, { enforce: true })).status).toBe(200);

    // taking the domain out gives up the claim
    expect((await save(a.c, { allowedDomains: [] })).status).toBe(200);
    expect(await workspaceForDomain(domain)).toBeNull();
  });

  it("a domain from before this check works until its grace period ends, unless its owner proves it elsewhere", async () => {
    const [a, b] = [await newAgency(), await newAgency()];
    const [orgA, orgB] = [await orgOf(a.email), await orgOf(b.email)];
    const domain = `grace${Date.now()}.example.com`;
    for (const x of [a, b]) await x.c.req("/api/settings/sso", { method: "PATCH", body: { ...sso, allowedDomains: [domain] } });
    const setGrace = (ms: number) => db.ssoDomain.updateMany({ where: { organizationId: orgA.id, domain }, data: { graceUntil: new Date(Date.now() + ms) } });
    await setGrace(60_000);
    expect(await workspaceForDomain(domain)).toBe(orgA.id);
    await setGrace(-1000);
    expect(await workspaceForDomain(domain)).toBeNull();
    await setGrace(60_000);
    const rowB = await db.ssoDomain.findFirstOrThrow({ where: { organizationId: orgB.id, domain } });
    await verifyDomain(orgB.id, domain, async () => [[txtRecord(rowB).value]]);
    expect(await workspaceForDomain(domain)).toBe(orgB.id);
  });

  it("only admins can see or verify domains, and an unknown one is refused", async () => {
    const { c } = await newAgency();
    const agent = await addMember(c, "AGENT");
    expect((await agent.c.req("/api/settings/sso/domains")).status).toBe(403);
    expect((await c.req("/api/settings/sso/domains", { body: { domain: "never-saved.example.com" } })).status).toBe(404);
  });

  it("enforcement pauses, instead of locking staff out, once the domain is no longer proven", async () => {
    const { c } = await newAgency();
    const agent = await addMember(c, "AGENT");
    const domain = `pause${Date.now()}.example.com`;
    const save = (enforce: boolean) => c.req("/api/settings/sso", { method: "PATCH", body: { ...sso, enforce, allowedDomains: [domain] } });
    await save(false);
    await proveDomain(domain);
    expect((await save(true)).status).toBe(200);
    const login = () => new Client().req("/api/auth/login", { body: { email: agent.email, password: "password123" } });
    expect((await login()).status).toBe(403);
    await db.ssoDomain.updateMany({ where: { domain }, data: { verifiedDomain: null, verifiedAt: null } });
    expect((await login()).status).toBe(200);
  });
});

describe("enquiry confirmation", () => {
  it("promises only what will happen, and says the same to new, known and automated senders", async () => {
    const { c, slug, email } = await newAgency();
    const org = await orgOf(email);
    const post = (body: object) => new Client().req(`/api/public/leads/${slug}`, { body: { name: "Asha", phone: P("9810000002"), consent: true, ...body } });
    const before = (await post({})).json;
    expect(before).toEqual({ ok: true, followUp: { next: "person" } }); // nothing connected yet

    await c.req("/api/settings/secrets", { method: "PATCH", body: { twilioAccountSid: "AC" + "0".repeat(32), twilioAuthToken: "0".repeat(32) } });
    // always inside contact hours, whatever time the tests run
    await db.organization.update({ where: { id: org.id }, data: { settings: { automation: { quietHoursStart: 0, quietHoursEnd: 0 }, channels: { twilioPhoneNumber: "+15005550006", twilioWhatsappNumber: "+15005550006" } } } });
    const known = await post({});
    expect(known.json.followUp.next).toBe("message_and_call");
    expect((await post({ phone: P("9810000003") })).json).toEqual(known.json);
    expect((await post({ phone: P("9810000004"), website: "http://spam.example" })).json).toEqual(known.json);
    expect((await post({ phone: P("9810000005"), consent: false })).json.followUp).toEqual({ next: "person" });
    expect(await db.lead.count({ where: { organizationId: org.id } })).toBe(3); // the trap field saved nothing
  });

  it("consent is only what the person ticked: true contacts them, false or missing is accepted and stays silent", async () => {
    const { slug, email } = await newAgency();
    const org = await orgOf(email);
    for (const [label, consent] of [["yes", true], ["no", false], ["missing", undefined]] as const) {
      const r = await new Client().req(`/api/public/leads/${slug}`, { body: { name: `Consent ${label}`, phone: P(`consent-${label}`), consent } });
      expect(r.status, r.text).toBe(200);
      const lead = await db.lead.findFirstOrThrow({ where: { organizationId: org.id, name: `Consent ${label}` } });
      const given = consent === true;
      expect(lead).toMatchObject({ consentCall: given, consentWhatsapp: given, consentSms: given, consentEmail: given });
      for (let i = 0; i < 5; i++) if ((await processDueJobs(50, { organizationId: org.id })) === 0) break;
      const automated = await db.job.count({ where: { organizationId: org.id, type: { in: ["ai_call", "welcome"] }, payload: { path: ["leadId"], equals: lead.id } } });
      if (given) expect(automated).toBeGreaterThan(0);
      else {
        expect(await db.message.count({ where: { leadId: lead.id } })).toBe(0);
        expect(await db.call.count({ where: { leadId: lead.id } })).toBe(0);
      }
    }
  });

  it("the website widget is valid JavaScript and carries no fixed promise", async () => {
    const js = await (await fetch(`${BASE}/widget.js`)).text();
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain("message_and_call.soon");
    expect(js).not.toContain("within minutes");
    // consent is asked for, unticked, and sent as answered
    expect(js).toContain('name="consent" type="checkbox"');
    expect(js).not.toMatch(/consent:\s*true|checkbox"[^>]*checked/);
    expect(js).toContain("/privacy/");
  });
});
