// Deleting a customer must leave no trace of their name, phone or email in any table.
import { afterEach, describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { deleteRecordings } from "@/lib/erase";
import { processDueJobs } from "@/lib/jobs";
import { applyRetention } from "@/lib/privacy";
import { handleRecording, voiceStep } from "@/lib/voice";
import { Client, P, newAgency } from "./helpers";

const orgOf = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email }, include: { organization: true } })).organization;
const callSid = () => `CA${sha256(`${Math.random()}`).slice(0, 32)}`;

/** Every table and row in the database whose text contains one of these strings (row data is compared as JSON). */
async function findAnywhere(needles: string[]) {
  const tables = await db.$queryRaw<{ t: string }[]>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name NOT LIKE '\\_%'`;
  const hits: string[] = [];
  for (const { t } of tables) {
    const rows = await db.$queryRaw<{ row: string }[]>`SELECT row_to_json(x)::text AS row FROM ${Prisma.raw(`"${t}"`)} x WHERE EXISTS (SELECT 1 FROM unnest(${needles}::text[]) n WHERE strpos(lower(row_to_json(x)::text), lower(n)) > 0)`;
    hits.push(...rows.map((r) => `${t}: ${r.row.slice(0, 300)}`));
  }
  return hits;
}

async function seedCustomer(c: Client, email: string) {
  const org = await orgOf(email);
  const uniq = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const name = `Zylphia${uniq} Quennell`;
  const mail = `zyl.${uniq}@example.com`;
  const phone = P(`erase-${uniq}`);
  await c.req("/api/settings/webhooks", { body: { url: "https://example.com/hook", events: ["*"] } });
  await db.webhookEndpoint.create({ data: { organizationId: org.id, url: "https://example.com/hook", secret: "s" } });
  const referrer = (await c.req("/api/leads", { body: { name: "Referrer Person", phone: P(`ref-${uniq}`) } })).json.lead;
  const { referralCode } = await db.lead.findUniqueOrThrow({ where: { id: referrer.id } });
  // through the public form, so the rate-limit counter and the referrer's timeline are real
  await new Client().req(`/api/public/leads/${org.slug}`, { body: { name, phone, email: mail, notes: `Call ${name} on ${phone}`, consent: true, ref: referralCode, locations: [`Near ${name}'s office`] } });
  const lead = await db.lead.findFirstOrThrow({ where: { organizationId: org.id, email: mail } });
  const at = { organizationId: org.id, leadId: lead.id };
  const full = lead.phoneNormalized!;
  const text = `${name} ${full} ${mail}`;
  await db.lead.update({ where: { id: lead.id }, data: { tags: [name], externalId: mail, winFactors: [{ label: text }], scoreReason: text, lostReason: `price (${text})`, timeline: text, language: name } });
  await c.req(`/api/leads/${lead.id}/notes`, { body: { text } });
  await db.activity.create({ data: { ...at, type: "ai", title: `Auto-filled: ${name}`, body: text, meta: { raw: text } } });
  await db.activity.create({ data: { ...at, type: "stage_change", title: "Stage: NEW → CONTACTED", body: text } });
  await db.task.create({ data: { ...at, title: `Call back ${name} on ${full}` } });
  await db.message.create({ data: { ...at, channel: "SMS", direction: "OUTBOUND", to: full, from: "+15005550006", subject: name, body: text, error: `The number ${full} is not valid` } });
  await db.message.create({ data: { organizationId: org.id, channel: "WHATSAPP", direction: "INBOUND", from: `whatsapp:${full}`, body: text } });
  const call = await db.call.create({ data: { ...at, providerSid: callSid(), recordingUrl: "https://api.twilio.com/x/RE1.mp3", summary: text, transcript: [{ role: "lead", text, at: "" }], objections: [text], extracted: { summary: text } } });
  await db.siteVisit.create({ data: { ...at, scheduledAt: new Date(), feedback: text, checkInLat: 13, checkInLng: 80 } });
  await db.trackingLink.create({ data: { ...at, code: `t${uniq}`, targetUrl: `https://example.com/?q=${mail}` } });
  const deal = await db.deal.create({ data: { ...at, title: `Flat for ${name}`, value: 5_000_000, notes: text, cancelReason: text, payments: { create: { label: `Token from ${name}`, amount: 1000, reference: text } } } });
  await db.document.create({ data: { ...at, dealId: deal.id, filename: `${name}-pan.pdf`, mime: "application/pdf", size: 1, sha256: "x", data: Buffer.from(text) } });
  await db.auditLog.create({ data: { organizationId: org.id, actorType: "user", action: "document.upload", targetType: "document", targetId: "gone", meta: { filename: `${name}.pdf`, leadId: lead.id } } });
  await db.auditLog.create({ data: { organizationId: org.id, actorType: "user", action: "lead.merge", targetType: "lead", targetId: lead.id, meta: { mergedId: "x", mergedName: name, mergedPhone: full } } });
  await db.auditLog.create({ data: { organizationId: org.id, actorType: "customer", action: "privacy.otp_sent", targetType: "lead", targetId: lead.id, meta: { errors: [`sms: ${full} unreachable`] } } });
  await db.notification.create({ data: { organizationId: org.id, title: `Hot lead: ${name}`, body: text, link: `/app/leads/${lead.id}` } });
  await db.notification.create({ data: { organizationId: org.id, title: "Today's plan: two calls", body: `Start with ${name}.`, link: "/app/tasks" } });
  for (const status of ["DONE", "FAILED", "PENDING"] as const)
    await db.job.create({ data: { organizationId: org.id, type: "webhook_delivery", status, runAt: new Date(Date.now() + 3600_000), payload: { endpointId: "x", event: "lead.created", data: { id: lead.id, name, phone: full, email: mail } }, lastError: status === "FAILED" ? `could not reach ${full}` : null } });
  await db.job.create({ data: { organizationId: org.id, type: "resend_message", status: "FAILED", payload: { messageId: "x" }, lastError: `no route to ${name}` } });
  await db.dataRequest.create({ data: { ...at, type: "delete", channel: "self_service", contact: sha256(mail), otpHash: "x" } });
  await db.leadImport.create({ data: { organizationId: org.id, status: "failed", totalRows: 2, chunks: { create: { startRow: 0, rows: [{ Name: name, Phone: phone, Email: mail }, { Name: "Someone Else", Phone: P(`else-${uniq}`) }] } } } });
  return { org, lead, call, deal, name, mail, full, phone, referrer };
}

describe("erasing a customer", () => {
  it("leaves no name, phone or email in any row of any table, and keeps the business record", async () => {
    const { c, email } = await newAgency();
    const s = await seedCustomer(c, email);
    const needles = [s.name, s.mail, s.phone]; // the local number is contained in the +91 form
    // a namesake prefix must not be touched
    const other = await db.job.create({ data: { organizationId: s.org.id, type: "webhook_delivery", payload: { data: { name: `${s.name.split(" ")[0]}a` } }, runAt: new Date(Date.now() + 3600_000) } });
    expect(new Set((await findAnywhere(needles)).map((h) => h.split(":")[0])).size).toBeGreaterThan(12); // the seed really is everywhere

    const r = await c.req(`/api/leads/${s.lead.id}/erase`, { body: { confirm: true } });
    expect(r.json.status, r.text).toBe("completed");
    expect(await findAnywhere(needles)).toEqual([]);

    const after = await db.lead.findUniqueOrThrow({ where: { id: s.lead.id }, include: { deals: true, activities: true, tasks: true } });
    expect(after).toMatchObject({ phone: null, email: null, winFactors: null, lostReason: "price", doNotContact: true });
    expect(after.deals[0].value).toBe(5_000_000);
    expect(after.activities.some((a) => a.title === "Stage: NEW → CONTACTED")).toBe(true);
    expect(after.tasks.every((t) => t.done)).toBe(true);
    expect((await db.call.findUniqueOrThrow({ where: { id: s.call.id } })).extracted).toBeNull();
    expect((await db.job.findUniqueOrThrow({ where: { id: other.id } })).status).toBe("PENDING");
    const chunk = await db.leadImportChunk.findFirstOrThrow({ where: { import: { organizationId: s.org.id } } });
    expect(chunk.rows).toMatchObject([{}, { Name: "Someone Else" }]);
    // no Twilio account here, so the trail says the recording is still there
    const log = await db.auditLog.findFirstOrThrow({ where: { targetId: s.lead.id, action: "privacy.anonymize" } });
    expect(log.meta).toMatchObject({ recordingsQueuedForDeletion: 0, recordingsLeftInTwilio: 1, recordingsLeftBecause: "Twilio is not connected" });
  });

  it("does not run a queued job whose customer has been erased", async () => {
    const { email } = await newAgency();
    const org = await orgOf(email);
    const job = await db.job.create({ data: { organizationId: org.id, type: "webhook_delivery", payload: { erased: true } } });
    await processDueJobs(50, { organizationId: org.id });
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("CANCELLED");
  });
});

describe("proof of accepted terms", () => {
  it("is kept when the workspace is deleted", async () => {
    const { email } = await newAgency();
    const org = await orgOf(email);
    const before = await db.legalAcceptance.count({ where: { organizationId: org.id } });
    expect(before).toBeGreaterThan(0);
    await db.organization.delete({ where: { id: org.id } });
    expect(await db.legalAcceptance.count({ where: { organizationId: org.id } })).toBe(before);
  });
});

describe("call recordings", () => {
  const connect = (c: Client) => c.req("/api/settings/secrets", { method: "PATCH", body: { twilioAccountSid: "AC" + "0".repeat(32), twilioAuthToken: "0".repeat(32) } });
  const queued = (organizationId: string) => db.job.findMany({ where: { organizationId, type: "delete_recordings" } });

  it("queues deletion in Twilio when a customer is erased, and when the retention period ends", async () => {
    const { c, email } = await newAgency();
    expect((await connect(c)).status).toBe(200);
    const s = await seedCustomer(c, email);
    await c.req(`/api/leads/${s.lead.id}/erase`, { body: { confirm: true } });
    expect((await queued(s.org.id)).map((j) => j.payload)).toEqual([{ callSids: [s.call.providerSid] }]);

    const old = await db.call.create({ data: { organizationId: s.org.id, leadId: s.referrer.id, providerSid: callSid(), recordingUrl: "https://x/RE2.mp3", transcript: [{ role: "lead", text: "hello", at: "" }], createdAt: new Date(Date.now() - 400 * 86400_000) } });
    await applyRetention(await orgOf(email));
    expect(await db.call.findUniqueOrThrow({ where: { id: old.id } })).toMatchObject({ recordingUrl: null, transcript: [] });
    expect((await queued(s.org.id)).map((j) => (j.payload as { callSids: string[] }).callSids[0])).toContain(old.providerSid);

    // the recording of a call that was still running when the customer was erased
    const late = await db.call.create({ data: { organizationId: s.org.id, leadId: s.lead.id, providerSid: callSid() } });
    await handleRecording(late.id, { RecordingUrl: "https://x/RE3" });
    expect((await db.call.findUniqueOrThrow({ where: { id: late.id } })).recordingUrl).toBeNull();
    expect((await queued(s.org.id)).map((j) => (j.payload as { callSids: string[] }).callSids[0])).toContain(late.providerSid);
  });

  it("deleting is safe to repeat: 404 is success, other errors are retried", async () => {
    const { email } = await newAgency();
    const org = await orgOf(email);
    const twilio = new Map([["CA1", ["RE1", "RE2"]], ["CA2", []]]);
    const missing = Object.assign(new Error("not found"), { status: 404 });
    const removed: string[] = [];
    const api = {
      list: async ({ callSid }: { callSid: string }) => {
        if (!twilio.has(callSid)) throw missing;
        return twilio.get(callSid)!.map((sid) => ({ sid }));
      },
      remove: async (sid: string) => {
        removed.push(sid);
        if (sid === "RE2") throw missing; // already deleted by someone else
      },
    };
    await deleteRecordings(org.id, ["CA1", "CA2", "CA-unknown"], api);
    await deleteRecordings(org.id, ["CA1"], api);
    expect(removed).toEqual(["RE1", "RE2", "RE1", "RE2"]);
    await expect(deleteRecordings(org.id, ["CA1"], { ...api, remove: async () => { throw Object.assign(new Error("busy"), { status: 503 }); } })).rejects.toThrow("busy");
  });

  it("spam that is deleted by the retention sweep takes its messages and calls with it", async () => {
    const { c, email } = await newAgency();
    const s = await seedCustomer(c, email);
    await db.lead.update({ where: { id: s.lead.id }, data: { isSpam: true, createdAt: new Date(Date.now() - 60 * 86400_000) } });
    await applyRetention(await orgOf(email));
    expect(await db.lead.findUnique({ where: { id: s.lead.id } })).toBeNull();
    expect(await findAnywhere([s.name, s.mail, s.phone])).toEqual([]);
  });
});

describe("what callers are told", () => {
  let orgId = "";
  afterEach(async () => { if (orgId) await db.organization.deleteMany({ where: { id: orgId } }); });
  it("says it is automated and recorded, and drops the recording notice when recording is off", async () => {
    const { email } = await newAgency();
    const org = await orgOf(email);
    orgId = org.id;
    const say = async (language: string, direction: "INBOUND" | "OUTBOUND", step = "start") => {
      const lead = await db.lead.create({ data: { organizationId: org.id, name: "Asha", language, phoneNormalized: "+919840012345" } });
      const call = await db.call.create({ data: { organizationId: org.id, leadId: lead.id, direction } });
      return voiceStep(call.id, step, {});
    };
    const set = (recordCalls: boolean) => db.organization.update({ where: { id: org.id }, data: { settings: { ai: { recordCalls } } } });
    await set(true);
    expect(await say("en", "OUTBOUND")).toMatch(/automated assistant.*being recorded/);
    expect(await say("hi", "OUTBOUND")).toMatch(/ऑटोमेटेड असिस्टेंट.*रिकॉर्ड की जा रही है/);
    expect(await say("ta", "OUTBOUND")).toMatch(/தானியங்கி உதவியாளர்.*பதிவு செய்யப்படுகிறது/);
    expect(await say("en", "INBOUND")).toMatch(/automated assistant.*written record/);
    expect(await say("en", "OUTBOUND", "bridge")).toContain("step=notice");
    expect(await say("en", "OUTBOUND", "notice")).toContain("being recorded");
    await set(false);
    const quiet = await say("en", "OUTBOUND");
    expect(quiet).toContain("automated assistant");
    expect(quiet).not.toContain("record");
    expect(await say("en", "OUTBOUND", "bridge")).not.toMatch(/notice|record/);
  });
});
