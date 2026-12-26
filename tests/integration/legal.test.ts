import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { LEGAL_VERSION } from "@/lib/company";
import { Client, addMember, newAgency } from "./helpers";

const signup = (over: object = {}) => {
  const email = `legal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.example`;
  return { email, body: { agencyName: "Legal Realty", name: "Owner", email, password: "password123", acceptTerms: true, ...over } };
};

describe("accepting the legal documents", () => {
  it("refuses a sign-up without acceptance and creates nothing", async () => {
    for (const acceptTerms of [undefined, false, "true"]) {
      const { email, body } = signup({ acceptTerms });
      const r = await new Client().req("/api/auth/signup", { body });
      expect(r.status).toBe(400);
      expect(r.json.error).toMatch(/Terms/);
      expect(await db.user.count({ where: { email } })).toBe(0);
    }
  });

  it("records who accepted what, when and from where at sign-up", async () => {
    const { email, body } = signup();
    expect((await new Client().req("/api/auth/signup", { body, headers: { "user-agent": "legal-test" } })).status).toBeLessThan(300);
    const user = await db.user.findFirstOrThrow({ where: { email } });
    expect(user.termsVersion).toBe(LEGAL_VERSION);
    expect(user.termsAcceptedAt).toBeInstanceOf(Date);
    const rows = await db.legalAcceptance.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ version: LEGAL_VERSION, method: "signup", userEmail: email, userAgent: "legal-test", organizationId: user.organizationId });
    expect(rows[0].documents).toEqual(["terms", "dpa", "privacy"]);
  });

  it("holds an invited user at the acceptance screen until they accept, once", async () => {
    const { c } = await newAgency();
    const agent = await addMember(c, "AGENT");
    const heading = "Review and accept the current terms";
    expect((await agent.c.req("/app/leads")).text).toContain(heading);
    expect((await agent.c.req("/api/legal/accept", { body: { accept: false, version: LEGAL_VERSION } })).status).toBe(400);
    expect((await agent.c.req("/api/legal/accept", { body: { accept: true, version: "2020-01-01" } })).status).toBe(409);
    expect((await agent.c.req("/api/legal/accept", { body: { accept: true, version: LEGAL_VERSION } })).status).toBe(200);
    expect((await agent.c.req("/api/legal/accept", { body: { accept: true, version: LEGAL_VERSION } })).status).toBe(200);
    const me = await db.legalAcceptance.findMany({ where: { method: "in_app", version: LEGAL_VERSION, userEmail: agent.email } });
    expect(me).toHaveLength(1);
    expect(me[0].documents).toEqual(["terms", "acceptable-use", "privacy"]);
    expect((await agent.c.req("/app/leads")).text).not.toContain(heading);
  });

  it("needs a session and a request from our own site", async () => {
    expect((await new Client().req("/api/legal/accept", { body: { accept: true, version: LEGAL_VERSION } })).status).toBe(401);
    const { c } = await newAgency();
    expect((await c.req("/api/legal/accept", { body: { accept: true, version: LEGAL_VERSION }, headers: { origin: "https://evil.example" } })).status).toBe(403);
  });

  it("serves every document to visitors and redirects the short addresses", async () => {
    for (const p of ["", "/terms", "/privacy", "/data-processing", "/acceptable-use", "/sub-processors", "/licences", "/licences/notices", "/grievance"]) expect((await new Client().req(`/legal${p}`)).status, p).toBe(200);
    for (const p of ["terms", "privacy"]) {
      const r = await new Client().req(`/${p}`, { redirect: "manual" });
      expect(r.status).toBe(308);
    }
  });
});
