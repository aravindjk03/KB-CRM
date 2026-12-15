import { z } from "zod";
import type { Lead, Organization, Prisma, Property, User } from "@prisma/client";
import { db } from "./db";
import { aiJSON, aiText } from "./ai";
import { matchScore } from "./matching";
import { money, STAGES } from "./format";
import { getSettings } from "./settings";
import { trackedLink } from "./tracking";
import { logActivity } from "./activity";
import { rescore } from "./leads";

function propLine(p: Property, currency: string) {
  return `[${p.id}] ${p.title} | ${p.listingType} | ${p.bedrooms ?? "-"}BHK ${p.propertyType} | ${p.locality}, ${p.city} | ${money(p.price, currency)}${p.listingType === "RENT" ? "/mo" : ""} | ${p.areaSqft ?? "-"} sqft | ${p.amenities.slice(0, 5).join(", ")}`;
}

// ---------------------------------------------------------------- WhatsApp / SMS assistant

const ReplySchema = z.object({
  reply: z.string().describe("WhatsApp reply, friendly, under 90 words, plain text"),
  recommendPropertyIds: z.array(z.string()).describe("0-3 inventory ids to send as links"),
  handoffToHuman: z.boolean().describe("true if the person asks for a human, wants to negotiate, or is ready to book"),
  wantsVisit: z.boolean(),
  extracted: z.object({
    intent: z.enum(["buy", "rent", "sell", "invest"]).nullable(),
    budgetMax: z.number().int().nullable(),
    locations: z.array(z.string()).nullable(),
    bedrooms: z.number().int().nullable(),
    timeline: z.string().nullable(),
  }),
});

/** AI reply to an inbound WhatsApp/SMS, grounded in the agency's live inventory. */
export async function assistantReply(org: Organization, lead: Lead, incoming: string) {
  const s = getSettings(org);
  const [history, props] = await Promise.all([
    db.message.findMany({ where: { leadId: lead.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.property.findMany({ where: { organizationId: org.id, status: "AVAILABLE" }, take: 300, orderBy: { updatedAt: "desc" } }),
  ]);
  const ranked = props
    .map((p) => ({ p, s: matchScore(lead, p) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 15)
    .map((x) => x.p);
  const r = await aiJSON(org, {
    system: `You are ${s.ai.agentName}, WhatsApp assistant for ${org.name} (real estate). Help people find property from INVENTORY only — never invent listings, prices, or availability. Ask one short question at a time to learn needs (buy/rent, area, budget, bedrooms, timeline). Offer site visits. Reply in the language the person writes in.

INVENTORY:
${ranked.map((p) => propLine(p, org.currency)).join("\n") || "(empty)"}`,
    prompt: `Lead profile: ${JSON.stringify({ name: lead.name, intent: lead.intent, budgetMax: lead.budgetMax, locations: lead.locations, bedrooms: lead.bedrooms })}

Recent conversation (oldest first):
${history
  .reverse()
  .map((m) => `${m.direction === "INBOUND" ? "THEM" : "US"}: ${m.body}`)
  .join("\n")}
THEM: ${incoming}`,
    schema: ReplySchema,
    effort: "low",
  });

  const upd: Prisma.LeadUpdateInput = {};
  const x = r.extracted;
  if (x.intent) upd.intent = x.intent;
  if (x.budgetMax) upd.budgetMax = x.budgetMax;
  if (x.locations?.length) upd.locations = Array.from(new Set([...lead.locations, ...x.locations]));
  if (x.bedrooms) upd.bedrooms = x.bedrooms;
  if (x.timeline) upd.timeline = x.timeline;
  if (Object.keys(upd).length) {
    await db.lead.update({ where: { id: lead.id }, data: upd });
    await rescore(lead.id);
  }

  let text = r.reply;
  const valid = r.recommendPropertyIds.filter((id) => ranked.some((p) => p.id === id)).slice(0, 3);
  for (const id of valid) {
    const p = ranked.find((q) => q.id === id)!;
    const url = await trackedLink(org, { leadId: lead.id, propertyId: id });
    text += `\n\n🏠 ${p.title} — ${money(p.price, org.currency)}\n${url}`;
    await db.leadProperty.upsert({
      where: { leadId_propertyId: { leadId: lead.id, propertyId: id } },
      create: { leadId: lead.id, propertyId: id, matchScore: matchScore(lead, p), status: "sent" },
      update: { status: "sent" },
    });
  }
  return { text, handoff: r.handoffToHuman, wantsVisit: r.wantsVisit };
}

// ---------------------------------------------------------------- Daily briefing

const BriefingSchema = z.object({
  headline: z.string(),
  priorities: z.array(z.object({ leadId: z.string(), action: z.string(), why: z.string() })).describe("top 5-8 leads to act on today, most important first"),
});

export async function dailyBriefing(org: Organization, user: Pick<User, "id" | "name">) {
  const leads = await db.lead.findMany({
    where: { organizationId: org.id, assignedToId: user.id, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] }, isSpam: false },
    orderBy: [{ score: "desc" }],
    take: 40,
    include: { visits: { where: { scheduledAt: { gte: new Date(Date.now() - 86400_000) } }, take: 2 } },
  });
  if (!leads.length) return { headline: "No open leads assigned to you yet.", priorities: [] as { leadId: string; action: string; why: string; name?: string }[] };
  const rows = leads.map((l) => ({
    id: l.id,
    name: l.name,
    stage: l.stage,
    score: l.score,
    heat: l.heatScore,
    lastContacted: l.lastContactedAt?.toISOString() ?? "never",
    followUpDue: l.nextFollowUpAt?.toISOString() ?? null,
    upcomingVisits: l.visits.map((v) => v.scheduledAt.toISOString()),
    budget: l.budgetMax,
    timeline: l.timeline,
  }));
  const out = await aiJSON(org, {
    system: "You are a sales manager for a real-estate agency. Prioritise the agent's day for maximum closings. Be specific and brief.",
    prompt: `Agent: ${user.name}. Now: ${new Date().toISOString()}.\nLeads:\n${JSON.stringify(rows)}`,
    schema: BriefingSchema,
    effort: "low",
  });
  const names = new Map(leads.map((l) => [l.id, l.name]));
  return { headline: out.headline, priorities: out.priorities.filter((p) => names.has(p.leadId)).map((p) => ({ ...p, name: names.get(p.leadId) })) };
}

// ---------------------------------------------------------------- Ask your data (safe structured query)

const QuerySchema = z.object({
  entity: z.enum(["leads", "properties", "calls", "visits"]),
  metric: z.enum(["count", "sum_deal_value", "avg_score", "list"]),
  groupBy: z.enum(["none", "source", "stage", "agent", "month", "city", "status"]),
  filters: z.object({
    stages: z.array(z.string()).nullable(),
    sources: z.array(z.string()).nullable(),
    createdAfter: z.string().nullable().describe("ISO date"),
    createdBefore: z.string().nullable().describe("ISO date"),
    minScore: z.number().int().nullable(),
    city: z.string().nullable(),
    agentName: z.string().nullable(),
  }),
  explanation: z.string().describe("one line describing what is being computed"),
});

export async function askData(org: Organization, question: string) {
  const agents = await db.user.findMany({ where: { organizationId: org.id }, select: { id: true, name: true } });
  const q = await aiJSON(org, {
    system: `Translate a real-estate CRM question into a query spec. Today is ${new Date().toISOString().slice(0, 10)}. Lead stages: NEW, CONTACTED, QUALIFIED, VISIT_SCHEDULED, VISITED, NEGOTIATION, BOOKED, CLOSED_WON, CLOSED_LOST. Lead sources look like: website, facebook, whatsapp, walkin, referral, partner, api, portal:<name>, inbound_call. Agents: ${agents.map((a) => a.name).join(", ")}.`,
    prompt: question,
    schema: QuerySchema,
    effort: "low",
  });
  const f = q.filters;
  const created: Prisma.DateTimeFilter = {};
  if (f.createdAfter && !isNaN(Date.parse(f.createdAfter))) created.gte = new Date(f.createdAfter);
  if (f.createdBefore && !isNaN(Date.parse(f.createdBefore))) created.lte = new Date(f.createdBefore);
  const agentId = f.agentName ? agents.find((a) => a.name.toLowerCase().includes(f.agentName!.toLowerCase()))?.id : undefined;

  let rows: Record<string, unknown>[] = [];
  if (q.entity === "leads") {
    const where: Prisma.LeadWhereInput = {
      organizationId: org.id,
      isSpam: false,
      ...(Object.keys(created).length ? { createdAt: created } : {}),
      ...(f.stages?.length ? { stage: { in: f.stages.filter((s): s is (typeof STAGES)[number] => (STAGES as readonly string[]).includes(s)) } } : {}),
      ...(f.sources?.length ? { OR: f.sources.map((s) => ({ source: { startsWith: s } })) } : {}),
      ...(f.minScore ? { score: { gte: f.minScore } } : {}),
      ...(agentId ? { assignedToId: agentId } : {}),
      ...(f.city ? { locations: { has: f.city } } : {}),
    };
    const leads = await db.lead.findMany({ where, include: { assignedTo: { select: { name: true } } }, take: 5000 });
    rows = leads.map((l) => ({
      id: l.id,
      name: l.name,
      source: l.source,
      stage: l.stage,
      agent: l.assignedTo?.name ?? "Unassigned",
      month: l.createdAt.toISOString().slice(0, 7),
      score: l.score,
      dealValue: l.dealValue ?? 0,
      city: l.locations[0] ?? "—",
      status: l.stage,
    }));
  } else if (q.entity === "properties") {
    const ps = await db.property.findMany({
      where: { organizationId: org.id, ...(Object.keys(created).length ? { createdAt: created } : {}), ...(f.city ? { city: { contains: f.city, mode: "insensitive" } } : {}) },
      take: 5000,
    });
    rows = ps.map((p) => ({ id: p.id, name: p.title, city: p.city, status: p.status, month: p.createdAt.toISOString().slice(0, 7), dealValue: p.price, score: p.views, source: p.listingType, stage: p.status, agent: "—" }));
  } else if (q.entity === "calls") {
    const cs = await db.call.findMany({ where: { organizationId: org.id, ...(Object.keys(created).length ? { createdAt: created } : {}) }, take: 5000 });
    rows = cs.map((c) => ({ id: c.id, name: c.outcome ?? c.status, status: c.outcome ?? c.status, source: c.mode, month: c.createdAt.toISOString().slice(0, 7), stage: c.status, agent: "—", city: "—", score: c.durationSec ?? 0, dealValue: 0 }));
  } else {
    const vs = await db.siteVisit.findMany({ where: { organizationId: org.id, ...(Object.keys(created).length ? { createdAt: created } : {}) }, include: { agent: { select: { name: true } } }, take: 5000 });
    rows = vs.map((v) => ({ id: v.id, name: v.status, status: v.status, stage: v.status, agent: v.agent?.name ?? "—", month: v.scheduledAt.toISOString().slice(0, 7), source: "—", city: "—", score: v.rating ?? 0, dealValue: 0 }));
  }

  const agg = (list: Record<string, unknown>[]) => {
    if (q.metric === "sum_deal_value") return list.reduce((a, r) => a + Number(r.dealValue || 0), 0);
    if (q.metric === "avg_score") return list.length ? Math.round(list.reduce((a, r) => a + Number(r.score || 0), 0) / list.length) : 0;
    return list.length;
  };
  let table: { label: string; value: number }[] = [];
  if (q.metric !== "list" && q.groupBy !== "none") {
    const groups = new Map<string, Record<string, unknown>[]>();
    for (const r of rows) {
      const k = String(r[q.groupBy] ?? "—");
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    table = [...groups.entries()].map(([label, list]) => ({ label, value: agg(list) })).sort((a, b) => b.value - a.value);
  }
  const total = q.metric === "list" ? rows.length : agg(rows);
  const answer = await aiText(org, {
    system: "Answer the CRM question in 1-2 plain sentences using only the numbers provided.",
    prompt: `Question: ${question}\nComputed: ${q.explanation}\nTotal: ${total}${q.metric === "sum_deal_value" ? ` (${org.currency})` : ""}\nBreakdown: ${JSON.stringify(table.slice(0, 15))}`,
    effort: "low",
    maxTokens: 1000,
  });
  return { answer, spec: q, total, table, list: q.metric === "list" ? rows.slice(0, 50) : [] };
}

// ---------------------------------------------------------------- Listing writer

const ListingSchema = z.object({
  portalDescription: z.string().describe("120-180 words for property portals"),
  instagramCaption: z.string().describe("with 5-8 relevant hashtags"),
  whatsappBlurb: z.string().describe("under 50 words"),
  highlights: z.array(z.string()).describe("4-6 bullet highlights"),
});

export async function writeListing(org: Organization, p: Property) {
  return aiJSON(org, {
    system: "You are an expert real-estate copywriter. Write vivid but strictly factual copy — never invent features not in the data.",
    prompt: `Agency: ${org.name}\nProperty data: ${JSON.stringify({
      title: p.title,
      type: p.propertyType,
      listing: p.listingType,
      price: money(p.price, org.currency),
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      areaSqft: p.areaSqft,
      locality: p.locality,
      city: p.city,
      amenities: p.amenities,
      notes: p.description,
    })}`,
    schema: ListingSchema,
    effort: "low",
  });
}

// ---------------------------------------------------------------- Voice note → CRM

const NoteSchema = z.object({
  summary: z.string().describe("clean note for the timeline"),
  updates: z.object({
    intent: z.enum(["buy", "rent", "sell", "invest"]).nullable(),
    budgetMin: z.number().int().nullable(),
    budgetMax: z.number().int().nullable(),
    locations: z.array(z.string()).nullable(),
    propertyTypes: z.array(z.string()).nullable(),
    bedrooms: z.number().int().nullable(),
    timeline: z.string().nullable(),
    needsLoan: z.boolean().nullable(),
    stage: z.enum(["CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON", "CLOSED_LOST"]).nullable(),
  }),
  tasks: z.array(z.object({ title: z.string(), dueAt: z.string().nullable().describe("ISO 8601 with offset") })),
});

export async function applyVoiceNote(org: Organization, lead: Lead, userId: string, text: string) {
  const r = await aiJSON(org, {
    system: `Extract CRM updates from a real-estate agent's spoken note. Today: ${new Date().toISOString()} (timezone ${org.timezone}). Currency: ${org.currency}; convert spoken amounts like "80 lakhs" to 8000000, "1.2 crore" to 12000000, "500k" to 500000. Only fill what the note states.`,
    prompt: `Lead: ${lead.name}\nNote: ${text}`,
    schema: NoteSchema,
    effort: "low",
  });
  const u = r.updates;
  const data: Prisma.LeadUpdateInput = {};
  if (u.intent) data.intent = u.intent;
  if (u.budgetMin) data.budgetMin = u.budgetMin;
  if (u.budgetMax) data.budgetMax = u.budgetMax;
  if (u.locations?.length) data.locations = Array.from(new Set([...lead.locations, ...u.locations]));
  if (u.propertyTypes?.length) data.propertyTypes = Array.from(new Set([...lead.propertyTypes, ...u.propertyTypes]));
  if (u.bedrooms) data.bedrooms = u.bedrooms;
  if (u.timeline) data.timeline = u.timeline;
  if (u.needsLoan != null) data.needsLoan = u.needsLoan;
  if (u.stage) data.stage = u.stage;
  if (Object.keys(data).length) await db.lead.update({ where: { id: lead.id }, data });
  for (const t of r.tasks) {
    const due = t.dueAt && !isNaN(Date.parse(t.dueAt)) ? new Date(t.dueAt) : null;
    await db.task.create({ data: { organizationId: org.id, leadId: lead.id, userId, title: t.title, dueAt: due } });
    if (due) await db.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: due } });
  }
  await logActivity({ organizationId: org.id, leadId: lead.id, userId, type: "note", title: "Voice note (AI-processed)", body: r.summary, meta: { raw: text } });
  await rescore(lead.id);
  return r;
}

// ---------------------------------------------------------------- Negotiation helper

const NegotiationSchema = z.object({
  fairRangeLow: z.number().int(),
  fairRangeHigh: z.number().int(),
  suggestedOpening: z.number().int(),
  talkingPoints: z.array(z.string()),
  risks: z.array(z.string()),
});

export async function negotiationHelp(org: Organization, p: Property, offer?: number | null) {
  const comps = await db.property.findMany({
    where: { organizationId: org.id, id: { not: p.id }, city: p.city, propertyType: p.propertyType, listingType: p.listingType },
    take: 40,
  });
  const ppsf = comps.filter((c) => c.areaSqft).map((c) => ({ title: c.title, locality: c.locality, price: c.price, sqft: c.areaSqft, perSqft: Math.round(c.price / (c.areaSqft || 1)), status: c.status }));
  const result = await aiJSON(org, {
    system: "You are a real-estate pricing analyst. Base your range on the comparables; say when data is thin.",
    prompt: `Subject: ${propLine(p, org.currency)}${p.previousPrice ? ` (previously ${p.previousPrice})` : ""}\nBuyer offer: ${offer ?? "none yet"}\nComparables (${ppsf.length}): ${JSON.stringify(ppsf)}`,
    schema: NegotiationSchema,
    effort: "medium",
  });
  return { ...result, comparablesUsed: ppsf.length };
}

// ---------------------------------------------------------------- Personalised follow-ups

export async function personalize(org: Organization, lead: Lead, template: string, channel: string) {
  return aiText(org, {
    system: `Rewrite a ${channel} message from a real-estate agency so it feels personal to this lead. Keep all links and facts exactly. Max 70 words. Plain text only.`,
    prompt: `Lead: ${JSON.stringify({ name: lead.name, intent: lead.intent, locations: lead.locations, bedrooms: lead.bedrooms, stage: lead.stage })}\nAgency: ${org.name}\nMessage: ${template}`,
    effort: "low",
    maxTokens: 1000,
  });
}

export { propLine };
