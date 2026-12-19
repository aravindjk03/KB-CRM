/** A4 — Conversion predictor: logistic regression trained nightly on each agency's own wins and losses. */
import type { Lead } from "@prisma/client";
import { db } from "../db";
import { explainLR, predictLR, trainLR, type LRModel } from "./logreg";
import { loadModel, saveModel } from "./store";

type Stats = { connectedCalls: number; visits: number; inbound: number; firstResponseMin: number | null };

export function winFeatures(l: Lead, s: Stats): Record<string, number> {
  const src = l.source.split(":")[0];
  const t = (l.timeline ?? "").toLowerCase();
  return {
    [`source_${src}`]: 1,
    has_phone: l.phoneNormalized ? 1 : 0,
    has_email: l.email ? 1 : 0,
    has_budget: l.budgetMax || l.budgetMin ? 1 : 0,
    has_location: l.locations.length ? 1 : 0,
    timeline_now: /immediate|now|week/.test(t) ? 1 : 0,
    timeline_months: /month/.test(t) ? 1 : 0,
    timeline_exploring: /explor/.test(t) ? 1 : 0,
    engagement: Math.log1p(l.heatScore),
    connected_calls: Math.log1p(s.connectedCalls),
    visits: Math.log1p(s.visits),
    inbound_messages: Math.log1p(s.inbound),
    slow_first_response: s.firstResponseMin === null ? 1 : Math.min(1, s.firstResponseMin / 240),
    referred: l.referredById ? 1 : 0,
    partner: l.partnerId ? 1 : 0,
  };
}

export const FACTOR_LABEL: Record<string, string> = {
  has_budget: "budget known", has_location: "area known", timeline_now: "buying now", timeline_exploring: "just exploring", engagement: "opens our links",
  connected_calls: "answered calls", visits: "site visits", inbound_messages: "replies on WhatsApp", slow_first_response: "slow first response", referred: "referral",
  partner: "partner lead", has_phone: "phone", has_email: "email",
};

async function statsFor(organizationId: string, leadIds?: string[]): Promise<Map<string, Stats>> {
  const where = { organizationId, ...(leadIds ? { leadId: { in: leadIds } } : {}) };
  const [calls, visits, inbound, firstOut] = await Promise.all([
    db.call.groupBy({ by: ["leadId"], where: { ...where, durationSec: { gt: 10 } }, _count: true }),
    db.siteVisit.groupBy({ by: ["leadId"], where: { ...where, status: { in: ["completed", "checked_in"] } }, _count: true }),
    db.message.groupBy({ by: ["leadId"], where: { ...where, direction: "INBOUND" }, _count: true }),
    db.message.groupBy({ by: ["leadId"], where: { ...where, direction: "OUTBOUND", status: "sent" }, _min: { createdAt: true } }),
  ]);
  const m = new Map<string, Stats>();
  const get = (id: string | null) => {
    if (!id) return null;
    if (!m.has(id)) m.set(id, { connectedCalls: 0, visits: 0, inbound: 0, firstResponseMin: null });
    return m.get(id)!;
  };
  calls.forEach((c) => get(c.leadId) && (get(c.leadId)!.connectedCalls = c._count));
  visits.forEach((c) => get(c.leadId) && (get(c.leadId)!.visits = c._count));
  inbound.forEach((c) => get(c.leadId) && (get(c.leadId)!.inbound = c._count));
  const leadsCreated = new Map((await db.lead.findMany({ where: { organizationId, ...(leadIds ? { id: { in: leadIds } } : {}) }, select: { id: true, createdAt: true } })).map((l) => [l.id, l.createdAt]));
  firstOut.forEach((c) => {
    const s = get(c.leadId);
    const created = c.leadId ? leadsCreated.get(c.leadId) : undefined;
    if (s && created && c._min.createdAt) s.firstResponseMin = Math.max(0, (c._min.createdAt.getTime() - created.getTime()) / 60_000);
  });
  return m;
}

const empty: Stats = { connectedCalls: 0, visits: 0, inbound: 0, firstResponseMin: null };
export const MIN_OUTCOMES = 20;
export const MIN_EACH_CLASS = 5;

export async function trainWin(organizationId: string) {
  const leads = await db.lead.findMany({ where: { organizationId, isSpam: false, stage: { in: ["CLOSED_WON", "BOOKED", "CLOSED_LOST"] }, NOT: { tags: { has: "demo" } } }, take: 20000 });
  const y = leads.map((l) => (l.stage === "CLOSED_LOST" ? 0 : 1));
  const pos = y.filter((v) => v === 1).length;
  if (leads.length < MIN_OUTCOMES || pos < MIN_EACH_CLASS || leads.length - pos < MIN_EACH_CLASS) return { trained: false, outcomes: leads.length, wins: pos };
  const stats = await statsFor(organizationId);
  const model = trainLR(leads.map((l) => winFeatures(l, stats.get(l.id) ?? empty)), y);
  await saveModel(organizationId, "win", model, model.metrics);
  return { trained: true, outcomes: leads.length, wins: pos, ...model.metrics };
}

/** Scores open leads (all, or the given ids) with the agency's model. No model yet → leaves winProb empty. */
export async function scoreWin(organizationId: string, leadIds?: string[]) {
  const model = await loadModel<LRModel>(organizationId, "win");
  if (!model) return 0;
  const leads = await db.lead.findMany({
    where: { organizationId, isSpam: false, anonymizedAt: null, stage: { notIn: ["CLOSED_WON", "CLOSED_LOST"] }, ...(leadIds ? { id: { in: leadIds } } : {}) },
    take: 20000,
  });
  const stats = await statsFor(organizationId, leadIds);
  for (const l of leads) {
    const f = winFeatures(l, stats.get(l.id) ?? empty);
    const p = predictLR(model, f);
    const factors = explainLR(model, f).map((x) => ({ factor: FACTOR_LABEL[x.feature] ?? x.feature.replace(/^source_/, "source: "), effect: Math.round(x.effect * 100) / 100 }));
    await db.lead.update({ where: { id: l.id }, data: { winProb: Math.round(p * 1000) / 1000, winFactors: factors } });
  }
  return leads.length;
}
