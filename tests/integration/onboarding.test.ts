import { beforeAll, describe, expect, it } from "vitest";
import { LEGAL_VERSION } from "@/lib/company";
import { Client, P, addMember, newAgency } from "./helpers";

type Reply = { points: number; total: number; rank: string; complete: boolean; started: boolean; dismissed: boolean; welcome: boolean; fresh: string[]; levelUp: string | null; tour: { steps: string[] }; levels: { id: string; missions: { id: string; doneAt: string | null; href: string }[] }[] };

const send = async (c: Client, body: unknown) => {
  const r = await c.req("/api/me/onboarding", { body });
  expect(r.status, r.text).toBe(200);
  return r.json as unknown as Reply;
};
const check = (c: Client) => send(c, { action: "check" });
const done = (r: Reply) => r.levels.flatMap((l) => l.missions.filter((m) => m.doneAt).map((m) => m.id));

let owner: Client;
let slug: string;
let leadId: string;

beforeAll(async () => {
  const a = await newAgency(true);
  owner = a.c;
  slug = a.slug;
});

describe("getting-started programme", () => {
  it("offers the welcome dialog to a new account, and demo data earns nothing", async () => {
    const r = await check(owner);
    expect(r).toMatchObject({ welcome: true, started: false, points: 0, rank: "trainee", fresh: [] });
    expect(done(r)).toEqual([]);
  });

  it("can't be talked into points", async () => {
    for (const body of [{ action: "check", points: 900 }, { action: "check", done: { deal: new Date().toISOString() } }, { action: "complete", mission: "deal" }, { action: "tour", step: "everything" }, [], "x"])
      expect((await owner.req("/api/me/onboarding", { body })).status).toBe(400);
    expect((await check(owner)).points).toBe(0);
  });

  it("needs a session and refuses other sites", async () => {
    expect((await new Client().req("/api/me/onboarding", { body: { action: "check" } })).status).toBe(401);
    expect((await owner.req("/api/me/onboarding", { body: { action: "check" }, headers: { Origin: "https://evil.example" } })).status).toBe(403);
  });

  it("finishes the tour after every step, also when they arrive together", async () => {
    const start = await send(owner, { action: "start" });
    expect(start).toMatchObject({ started: true, welcome: false });
    await Promise.all(start.tour.steps.map((step) => send(owner, { action: "tour", step })));
    const r = await check(owner);
    expect(r).toMatchObject({ points: 100, rank: "associate" });
  });

  it("verifies each piece of work once it exists, in this person's name", async () => {
    const lead = await owner.req("/api/leads", { body: { name: "Practice Buyer", phone: P("guide-1"), source: "walkin" } });
    leadId = lead.json.lead.id;
    expect((await check(owner)).fresh).toEqual(["lead"]);
    expect((await check(owner)).fresh).toEqual([]);

    await owner.req(`/api/leads/${leadId}/notes`, { body: { text: "Prefers a corner flat" } });
    expect((await check(owner)).fresh).toEqual(["note"]);

    await owner.req(`/api/leads/${leadId}/visits`, { body: { scheduledAt: new Date(Date.now() + 3 * 86400_000).toISOString() } });
    // booking a visit moves the lead by itself; that is not the "move a lead" mission
    expect((await check(owner)).fresh).toEqual(["visit"]);

    await owner.req(`/api/leads/${leadId}`, { method: "PATCH", body: { stage: "VISITED" } });
    expect((await check(owner)).fresh).toEqual(["stage"]);

    await owner.req("/api/tasks", { body: { title: "Buy printer paper" } });
    expect((await check(owner)).fresh).toEqual([]);
    await owner.req("/api/tasks", { body: { title: "Send floor plan", leadId, dueAt: "2030-01-05T10:30:00.000Z" } });
    expect((await check(owner)).fresh).toEqual(["task"]);

    const deal = await owner.req("/api/deals", { body: { leadId, title: "Flat 4B", value: 9_000_000 } });
    expect(deal.status, deal.text).toBe(201);
    expect(await check(owner)).toMatchObject({ fresh: ["deal"], levelUp: "deal", rank: "consultant", points: 500 });
  });

  it("keeps what was earned after the record is deleted", async () => {
    await owner.req(`/api/leads/${leadId}`, { method: "DELETE" });
    expect((await check(owner)).points).toBe(500);
  });

  it("verifies the agency set-up", async () => {
    await owner.req("/api/properties", { body: { title: "Our first listing", listingType: "SALE", propertyType: "apartment", price: 5_000_000, locality: "Adyar", city: "Chennai" } });
    expect((await check(owner)).fresh).toEqual(["property"]);

    // a website lead typed in by staff is not an enquiry through the form
    await owner.req("/api/leads", { body: { name: "Typed In", phone: P("guide-2"), source: "website" } });
    expect((await check(owner)).fresh).toEqual([]);
    const enquiry = await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Real Visitor", phone: P("guide-3"), source: "form", consent: true } });
    expect(enquiry.status, enquiry.text).toBe(200);
    expect((await check(owner)).fresh).toEqual(["form"]);
  });

  it("shows agents their own missions and progress only", async () => {
    const agent = await addMember(owner, "AGENT");
    expect((await check(owner)).fresh).toEqual(["team"]);
    const r = await check(agent.c);
    expect(r.levels.map((l) => l.id)).toEqual(["orientation", "deal"]);
    // added by an admin, so they have not accepted the terms yet: nothing is offered until they do
    expect(r).toMatchObject({ points: 0, welcome: false });
    expect((await agent.c.req("/api/legal/accept", { body: { accept: true, version: LEGAL_VERSION } })).status).toBe(200);
    expect(await check(agent.c)).toMatchObject({ points: 0, welcome: true });
  });

  it("does not count another agency's work", async () => {
    const other = await newAgency(false);
    expect(done(await check(other.c))).toEqual([]);
  });

  it("dismisses for good and comes back on request", async () => {
    expect(await send(owner, { action: "dismiss" })).toMatchObject({ dismissed: true });
    expect((await owner.req("/api/me/onboarding")).json).toMatchObject({ dismissed: true });
    expect(await send(owner, { action: "start" })).toMatchObject({ dismissed: false, started: true });
  });
});
