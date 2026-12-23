// Exercises the background job pipeline directly against the test database
// (the same code the worker / cron endpoint runs).
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { processDueJobs } from "@/lib/jobs";
import { voiceStep, handleCallStatus } from "@/lib/voice";
import { Client, P, newAgency } from "./helpers";

async function runAllDue(orgId: string) {
  await db.job.updateMany({ where: { organizationId: orgId, status: "PENDING", type: { in: ["welcome", "match_lead", "enroll_sequences", "missed_call_message"] } }, data: { runAt: new Date(Date.now() - 1000) } });
  // scoped to this test's agency: the shared test DB holds other runs' jobs
  for (let i = 0; i < 5; i++) if ((await processDueJobs(50, { organizationId: orgId })) === 0) break;
}

describe("speed-to-lead automation", () => {
  it("sends the welcome in the customer's language and records it", async () => {
    const { slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Karthik Raja", phone: P("9840012345"), language: "ta", consent: true } });
    await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Priya Sharma", phone: P("9810012345"), language: "hi", consent: true } });
    await runAllDue(org.id);
    const msgs = await db.message.findMany({ where: { organizationId: org.id, channel: "WHATSAPP" }, include: { lead: true } });
    const ta = msgs.find((m) => m.lead?.name === "Karthik Raja");
    const hi = msgs.find((m) => m.lead?.name === "Priya Sharma");
    expect(ta?.body).toContain("வணக்கம்");
    expect(hi?.body).toContain("नमस्ते");
    // No Twilio configured in tests: recorded as not_configured instead of crashing the pipeline
    expect(ta?.status).toBe("not_configured");
    const jobs = await db.job.findMany({ where: { organizationId: org.id, type: { in: ["welcome", "match_lead"] } } });
    expect(jobs.every((j) => j.status === "DONE")).toBe(true);
  });

  it("schedules an AI call and enrols nurture sequences", async () => {
    const { slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    await new Client().req(`/api/public/leads/${slug}`, { body: { name: "Call Me", phone: P("9840099999"), consent: true } });
    await runAllDue(org.id);
    expect(await db.job.count({ where: { organizationId: org.id, type: "ai_call" } })).toBe(1);
    expect(await db.sequenceEnrollment.count({ where: { lead: { organizationId: org.id } } })).toBeGreaterThan(0);
  });

  it("never contacts spam or opted-out leads (while a consented control lead is contacted)", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const control = (await c.req("/api/leads", { body: { name: "Control Lead", phone: P("9840077776"), consent: true } })).json.lead;
    const opted = (await c.req("/api/leads", { body: { name: "Opted Out", phone: P("9840077777"), consent: true } })).json.lead;
    await c.req(`/api/leads/${opted.id}`, { method: "PATCH", body: { doNotContact: true } });
    const spam = (await c.req("/api/leads", { body: { name: "test test", phone: P("9840077778"), email: "x@mailinator.com", consent: true } })).json;
    expect(spam.spam).toBeTruthy();
    await runAllDue(org.id);
    // the guard is what stops them: the control lead did get a (provider-less) welcome attempt
    expect(await db.message.count({ where: { leadId: control.id, direction: "OUTBOUND" } })).toBeGreaterThan(0);
    expect(await db.message.count({ where: { leadId: opted.id } })).toBe(0);
    expect(await db.message.count({ where: { leadId: spam.lead.id } })).toBe(0);
  });

  it("leads without explicit consent are never auto-contacted (opt-in only)", async () => {
    const { c, slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const lead = (await c.req("/api/leads", { body: { name: "No Consent", phone: P("9840077779") } })).json.lead;
    expect(lead.consentWhatsapp).toBe(false);
    await runAllDue(org.id);
    expect(await db.message.count({ where: { leadId: lead.id } })).toBe(0);
    expect(await db.job.count({ where: { organizationId: org.id, type: "ai_call", payload: { path: ["leadId"], equals: lead.id } } })).toBe(0);
  });
});

describe("AI voice agent call flow", () => {
  it("greets in Tamil/Hindi, detects voicemail and schedules retries", async () => {
    const { slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const lead = await db.lead.create({ data: { organizationId: org.id, name: "Karthik", phone: P("9840011111"), phoneNormalized: `+91${P("9840011111")}`, language: "ta" } });
    const call = await db.call.create({ data: { organizationId: org.id, leadId: lead.id, mode: "ai" } });
    const start = await voiceStep(call.id, "start", {});
    expect(start).toContain('language="ta-IN"');
    expect(start).toContain("வணக்கம் Karthik");
    expect(start).toContain("<Gather");
    const vm = await voiceStep(call.id, "start", { AnsweredBy: "machine_start" });
    expect(vm).toContain("<Hangup/>");
    await handleCallStatus(call.id, { CallStatus: "no-answer" });
    const retry = await db.job.findFirst({ where: { organizationId: org.id, type: "ai_call" } });
    expect(retry?.payload).toMatchObject({ leadId: lead.id, attempt: 2 });
    expect(await db.job.count({ where: { organizationId: org.id, type: "missed_call_message" } })).toBe(1);
  });

  it("hands over to a human when the AI is unavailable", async () => {
    const { slug } = await newAgency();
    const org = await db.organization.findUniqueOrThrow({ where: { slug } });
    const lead = await db.lead.create({ data: { organizationId: org.id, name: "Ravi", phone: P("9840022222"), phoneNormalized: `+91${P("9840022222")}` } });
    const call = await db.call.create({ data: { organizationId: org.id, leadId: lead.id, mode: "ai" } });
    const turn = await voiceStep(call.id, "turn", { SpeechResult: "Looking for a 2BHK" });
    expect(turn).toMatch(/consultant/i);
    expect(turn).toContain("<Hangup/>");
  });
});
