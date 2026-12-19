/** A9 — Site-visit no-show predictor. Learned per agency once there is history; a transparent heuristic before that. */
import type { SiteVisit, Lead } from "@prisma/client";
import { db } from "../db";
import { predictLR, trainLR, type LRModel } from "./logreg";
import { loadModel, saveModel } from "./store";

type V = SiteVisit & { lead: Lead };

async function visitFeatures(v: V, tz: string): Promise<Record<string, number>> {
  const leadHours = (v.scheduledAt.getTime() - v.createdAt.getTime()) / 3600_000;
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).format(v.scheduledAt)) % 24;
  const day = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(v.scheduledAt);
  const [confirmed, priorNoShows] = await Promise.all([
    db.message.count({ where: { leadId: v.leadId, direction: "INBOUND", intent: "confirm", createdAt: { gte: v.createdAt, lte: v.scheduledAt } } }),
    db.siteVisit.count({ where: { leadId: v.leadId, status: "no_show", scheduledAt: { lt: v.scheduledAt } } }),
  ]);
  return {
    booked_days_ahead: Math.log1p(Math.max(0, leadHours) / 24),
    evening: hour >= 17 ? 1 : 0,
    weekend: day === "Sat" || day === "Sun" ? 1 : 0,
    lead_score: v.lead.score / 100,
    confirmed: confirmed ? 1 : 0,
    prior_no_show: priorNoShows ? 1 : 0,
    referral: v.lead.source === "referral" ? 1 : 0,
    has_property: v.propertyId ? 1 : 0,
  };
}

/** Before an agency has enough history: simple, explainable rules. */
export function heuristicRisk(f: Record<string, number>) {
  let r = 0.2;
  if (f.booked_days_ahead > Math.log1p(7)) r += 0.15;
  if (!f.confirmed) r += 0.1;
  else r -= 0.15;
  if (f.lead_score < 0.4) r += 0.1;
  if (f.prior_no_show) r += 0.25;
  if (f.referral) r -= 0.05;
  return Math.max(0.02, Math.min(0.95, r));
}

export async function trainNoShow(organizationId: string) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const past = await db.siteVisit.findMany({ where: { organizationId, status: { in: ["completed", "checked_in", "no_show"] } }, include: { lead: true }, take: 5000 });
  const y = past.map((v) => (v.status === "no_show" ? 1 : 0));
  const noShows = y.filter(Boolean).length;
  if (past.length < 30 || noShows < 5 || past.length - noShows < 5) return { trained: false, visits: past.length, noShows };
  const rows = [];
  for (const v of past) rows.push(await visitFeatures(v, org.timezone));
  const model = trainLR(rows, y);
  await saveModel(organizationId, "noshow", model, model.metrics);
  return { trained: true, visits: past.length, noShows, ...model.metrics };
}

export async function noShowRisk(v: V, tz: string) {
  const f = await visitFeatures(v, tz);
  const model = await loadModel<LRModel>(v.organizationId, "noshow");
  return model ? predictLR(model, f) : heuristicRisk(f);
}
