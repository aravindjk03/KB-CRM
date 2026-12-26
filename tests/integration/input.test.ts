// What people leave blank must save, and what the database can't hold must be a clear 400, never a 500.
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { Client, newAgency } from "./helpers";

describe("blank and unusual input", () => {
  it("saves a property and the settings when the optional links are blank", async () => {
    const { c, email } = await newAgency();
    const flat = { title: "Lake View 2BHK", price: 6_500_000, city: "Chennai", locality: "Porur" };
    const made = await c.req("/api/properties", { body: { ...flat, brochureUrl: "", tourUrl: "", images: [], ownerId: "" } });
    expect(made.status, made.text).toBeLessThan(300);
    const { id } = made.json.property;
    await c.req(`/api/properties/${id}`, { method: "PATCH", body: { tourUrl: "https://example.com/tour" } });
    const cleared = await c.req(`/api/properties/${id}`, { method: "PATCH", body: { ...flat, brochureUrl: "", tourUrl: "" } });
    expect(cleared.status, cleared.text).toBe(200);
    expect(await db.property.findUniqueOrThrow({ where: { id } })).toMatchObject({ brochureUrl: null, tourUrl: null, ownerId: null });

    const saved = await c.req("/api/settings", { method: "PATCH", body: { name: "Blank Links Realty", logoUrl: "" } });
    expect(saved.status, saved.text).toBe(200);
    const { organization } = await db.user.findUniqueOrThrow({ where: { email }, include: { organization: true } });
    expect(organization).toMatchObject({ name: "Blank Links Realty", logoUrl: null });

    for (const link of ["not a link", "javascript:alert(1)", "http://["]) {
      expect((await c.req(`/api/properties/${id}`, { method: "PATCH", body: { tourUrl: link } })).status, link).toBe(400);
      expect((await c.req("/api/settings", { method: "PATCH", body: { logoUrl: link } })).status, link).toBe(400);
    }
  });

  it("treats a blank related record as none", async () => {
    const { c } = await newAgency();
    const { lead } = (await c.req("/api/leads", { body: { name: "Asha", email: "asha@example.com" } })).json;
    expect((await c.req(`/api/leads/${lead.id}`, { method: "PATCH", body: { assignedToId: "" } })).status).toBe(200);
    expect((await c.req("/api/tasks", { body: { title: "Call back", leadId: "", userId: "" } })).status).toBe(201);
    expect((await c.req("/api/deals", { body: { leadId: lead.id, title: "Flat", value: 100, propertyId: "", ownerId: "" } })).status).toBe(201);
  });

  it("never answers 500 to text, numbers or dates the database can't store", async () => {
    const { c, slug } = await newAgency();
    const made = await c.req("/api/leads", { body: { name: "As\u0000ha \ud800", email: "odd@example.com", notes: "a\u0000b" } });
    expect(made.status, made.text).toBeLessThan(300);
    expect(await db.lead.findUniqueOrThrow({ where: { id: made.json.lead.id } })).toMatchObject({ name: "Asha \ufffd", notes: "ab" });
    const leadId = made.json.lead.id;
    expect((await c.req(`/api/leads/${leadId}`, { method: "PATCH", body: { budgetMax: 1e15 } })).status).toBe(400);
    expect((await c.req("/api/properties", { body: { title: "Flat", price: 1e15, city: "Chennai", locality: "Porur" } })).status).toBe(400);
    expect((await c.req("/api/deals", { body: { leadId, title: "Flat", value: 100, expectedCloseDate: "2026-99-99" } })).status).toBe(400);
    expect((await c.req("/api/leads?q=%00")).status).toBe(400);
    expect((await new Client().req(`/api/public/leads/${slug}`, { body: ["not an object"] })).status).toBe(400);
  });
});
