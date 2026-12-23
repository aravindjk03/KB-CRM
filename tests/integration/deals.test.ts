// Deals, payment milestones, commissions, documents, calendar feed and CSV-import consent.
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addMember, BASE, Client, P, newAgency } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").toString("base64");

async function agencyWithLead() {
  const a = await newAgency();
  await a.c.req("/api/settings", { method: "PATCH", body: { settings: { commissions: { agentPct: 1.5 } } } });
  const lead = (await a.c.req("/api/leads", { body: { name: "Deal Buyer", phone: P("9870000001") } })).json.lead;
  return { ...a, lead };
}

describe("deals and payments", () => {
  it("opens a deal with a token + balance plan and an agent commission, and moves the lead", async () => {
    const { c, lead } = await agencyWithLead();
    const r = await c.req("/api/deals", { body: { leadId: lead.id, title: "3BHK A-1204", value: 9_000_000, bookingAmount: 200_000, expectedCloseDate: "2027-03-31" } });
    expect(r.status, r.text).toBe(201);
    const deal = r.json.deal;
    expect(deal.payments.map((p: { amount: number }) => p.amount)).toEqual([200_000, 8_800_000]);
    expect(deal.commissions).toHaveLength(1);
    expect(deal.commissions[0]).toMatchObject({ pct: 1.5, amount: 135_000, status: "pending" });
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).stage).toBe("NEGOTIATION");

    // token received → lead BOOKED; value change re-prices pending commission
    const pay = deal.payments[0];
    expect((await c.req(`/api/deals/${deal.id}/payments/${pay.id}`, { method: "PATCH", body: { paid: true, reference: "UTR123" } })).status).toBe(200);
    expect((await c.req(`/api/deals/${deal.id}`, { method: "PATCH", body: { stage: "token_paid", value: 10_000_000 } })).status).toBe(200);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).stage).toBe("BOOKED");
    expect((await db.commission.findFirstOrThrow({ where: { dealId: deal.id } })).amount).toBe(150_000);

    // closing approves the commission and wins the lead
    expect((await c.req(`/api/deals/${deal.id}`, { method: "PATCH", body: { stage: "closed" } })).status).toBe(200);
    const lead2 = await db.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(lead2.stage).toBe("CLOSED_WON");
    expect(lead2.closedAt).not.toBeNull();
    const com = await db.commission.findFirstOrThrow({ where: { dealId: deal.id } });
    expect(com.status).toBe("approved");

    // payout: approved → paid exactly once, then final
    expect((await c.req(`/api/commissions/${com.id}`, { method: "PATCH", body: { status: "paid" } })).status).toBe(200);
    expect((await c.req(`/api/commissions/${com.id}`, { method: "PATCH", body: { status: "pending" } })).status).toBe(409);
    expect((await c.req(`/api/deals/${deal.id}`, { method: "DELETE" })).status).toBe(409);
  });

  it("validates input, voids commissions on cancel, and needs a reason", async () => {
    const { c, lead } = await agencyWithLead();
    expect((await c.req("/api/deals", { body: { leadId: lead.id, title: "x", value: 100, bookingAmount: 500 } })).status).toBe(400);
    const deal = (await c.req("/api/deals", { body: { leadId: lead.id, title: "Plot 7", value: 3_000_000 } })).json.deal;
    expect((await c.req(`/api/deals/${deal.id}`, { method: "PATCH", body: { stage: "cancelled" } })).status).toBe(400);
    expect((await c.req(`/api/deals/${deal.id}`, { method: "PATCH", body: { stage: "cancelled", cancelReason: "loan rejected" } })).status).toBe(200);
    expect((await db.commission.findFirstOrThrow({ where: { dealId: deal.id } })).status).toBe("void");
  });

  it("keeps agencies and agents apart", async () => {
    const { c, lead } = await agencyWithLead();
    const deal = (await c.req("/api/deals", { body: { leadId: lead.id, title: "Villa", value: 5_000_000 } })).json.deal;
    const other = await newAgency();
    expect((await other.c.req(`/api/deals/${deal.id}`)).status).toBe(404);
    expect((await other.c.req("/api/deals", { body: { leadId: lead.id, title: "steal", value: 1 } })).status).toBe(404);
    // an agent can't see a colleague's lead's deal, approve commissions, or reassign
    const agent = await addMember(c, "AGENT");
    const mgrLead = (await c.req("/api/leads", { body: { name: "Owned By Owner", phone: P("9870000009") } })).json.lead;
    await c.req(`/api/leads/${mgrLead.id}`, { method: "PATCH", body: { assignedToId: (await db.user.findFirstOrThrow({ where: { organizationId: lead.organizationId, role: "OWNER" } })).id } });
    const d2 = (await c.req("/api/deals", { body: { leadId: mgrLead.id, title: "Owner deal", value: 1_000_000 } })).json.deal;
    expect((await agent.c.req(`/api/deals/${d2.id}`)).status).toBe(404);
    const com = await db.commission.findFirstOrThrow({ where: { dealId: deal.id } });
    expect((await agent.c.req(`/api/commissions/${com.id}`, { method: "PATCH", body: { status: "approved" } })).status).toBe(403);
  });

  it("partner-sourced leads get the partner's commission", async () => {
    const { c } = await newAgency();
    const partner = (await c.req("/api/partners", { body: { name: "Broker Bala", commissionPct: 2 } })).json.partner;
    expect((await new Client().req(`/api/portal/partner/${partner.portalToken}`, { body: { name: "Partner Client", phone: P("9870000020") } })).status).toBe(201);
    const lead = await db.lead.findFirstOrThrow({ where: { partnerId: partner.id } });
    const deal = (await c.req("/api/deals", { body: { leadId: lead.id, title: "2BHK", value: 6_000_000 } })).json.deal;
    expect(deal.commissions).toEqual([expect.objectContaining({ partnerId: partner.id, pct: 2, amount: 120_000 })]);
  });
});

describe("documents", () => {
  it("stores real files, refuses disguised ones, downloads safely and deletes on anonymisation", async () => {
    const { c, lead } = await agencyWithLead();
    const up = await c.req("/api/documents", { body: { filename: "aadhaar.pdf", data: PDF, kind: "kyc", leadId: lead.id } });
    expect(up.status, up.text).toBe(201);
    expect((await c.req("/api/documents", { body: { filename: "x.pdf", data: Buffer.from("<script>alert(1)</script>").toString("base64"), leadId: lead.id } })).status).toBe(415);
    expect((await c.req("/api/documents", { body: { filename: "x.html", data: PDF, leadId: lead.id } })).status).toBe(415);

    const dl = await fetch(`${BASE}/api/documents/${up.json.document.id}`, { headers: { Cookie: c.cookie } });
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(dl.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await dl.arrayBuffer()).toString("base64")).toBe(PDF);

    const other = await newAgency();
    expect((await other.c.req(`/api/documents/${up.json.document.id}`)).status).toBe(404);

    expect((await c.req(`/api/leads/${lead.id}/erase`, { body: { confirm: true } })).status).toBe(200);
    expect(await db.document.count({ where: { leadId: lead.id } })).toBe(0);
  });
});

describe("calendar feed", () => {
  it("serves the agent's visits as iCalendar behind a revocable secret", async () => {
    const { c, lead } = await agencyWithLead();
    const at = new Date(Date.now() + 2 * 86400_000);
    at.setUTCHours(5, 30, 0, 0);
    expect((await c.req(`/api/leads/${lead.id}/visits`, { body: { scheduledAt: at.toISOString() } })).status).toBe(201);
    const { url } = (await c.req("/api/me/calendar", { body: {} })).json;
    const path = new URL(url).pathname;
    const ics = await fetch(`${BASE}${path}`);
    expect(ics.status).toBe(200);
    expect(ics.headers.get("content-type")).toContain("text/calendar");
    const text = await ics.text();
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("Site visit: Deal Buyer");
    expect(text).toMatch(/DTSTART:\d{8}T053000Z/);
    // rotate: the old link stops working
    await c.req("/api/me/calendar", { body: {} });
    expect((await fetch(`${BASE}${path}`)).status).toBe(404);
    expect((await fetch(`${BASE}/api/calendar/not-a-token`)).status).toBe(404);
  });
});

describe("CSV import consent", () => {
  it("never assumes consent, honours a consent column, and reports bad rows", async () => {
    const { c, email } = await newAgency();
    const r = await c.req("/api/leads/import", {
      body: {
        rows: [
          { name: "Opted In", phone: P("9870000101"), consent: "yes" },
          { name: "Unknown", phone: P("9870000102") },
          { name: "", phone: P("9870000103") },
          { name: "No Contact" },
          { name: "Budget Text", phone: P("9870000104"), budget: "80 lakh" },
        ],
      },
    });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ created: 3, failed: 2 });
    expect(r.json.errors.map((e: { row: number }) => e.row)).toEqual([4, 5]);
    const leads = await db.lead.findMany({ where: { name: { in: ["Opted In", "Unknown", "Budget Text"] }, organization: { users: { some: { email } } } } });
    expect(leads.find((l) => l.name === "Opted In")?.consentWhatsapp).toBe(true);
    expect(leads.find((l) => l.name === "Unknown")?.consentWhatsapp).toBe(false);
    expect(leads.find((l) => l.name === "Budget Text")?.budgetMax).toBe(8_000_000);
  });
});
