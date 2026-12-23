/** Merges a duplicate lead into the primary one: moves all history, fills gaps, then deletes the duplicate. */
import { db } from "../db";
import { audit, type Actor } from "../audit";
import { logActivity } from "../activity";
import { rescore } from "../leads";
import { HttpError } from "../errors";

// Pipeline order; CLOSED_LOST sits low so a live deal on either side wins over a lost one.
const ORDER = ["CLOSED_LOST", "NEW", "CONTACTED", "QUALIFIED", "VISIT_SCHEDULED", "VISITED", "NEGOTIATION", "BOOKED", "CLOSED_WON"];

export async function mergeLeads(organizationId: string, primaryId: string, duplicateId: string, actor: Actor) {
  if (primaryId === duplicateId) throw new HttpError(400, "Cannot merge a lead into itself");
  const [p, d] = await Promise.all([
    db.lead.findFirst({ where: { id: primaryId, organizationId } }),
    db.lead.findFirst({ where: { id: duplicateId, organizationId } }),
  ]);
  if (!p || !d) throw new HttpError(404, "Lead not found");
  // Privacy: never pull personal data back into an anonymized record, or delete one under legal hold.
  if (p.anonymizedAt || d.anonymizedAt) throw new HttpError(409, "One of these leads was anonymized on request and can't be merged.");
  if (d.legalHoldUntil && d.legalHoldUntil > new Date()) throw new HttpError(409, "The duplicate holds transaction records under legal retention; merge it the other way round.");

  await db.$transaction(async (tx) => {
    // Re-read inside the transaction so concurrent edits (heat score, stage) aren't lost.
    const [pp, dd] = await Promise.all([tx.lead.findUniqueOrThrow({ where: { id: p.id } }), tx.lead.findUniqueOrThrow({ where: { id: d.id } })]);
    const move = { where: { leadId: d.id }, data: { leadId: p.id } };
    await tx.activity.updateMany(move);
    await tx.task.updateMany(move);
    await tx.siteVisit.updateMany(move);
    await tx.call.updateMany(move);
    await tx.message.updateMany(move);
    await tx.trackingLink.updateMany(move);
    // deals and files would otherwise be cascade-deleted with the duplicate
    await tx.deal.updateMany(move);
    await tx.document.updateMany(move);
    // the primary must never end up referring itself
    await tx.lead.updateMany({ where: { referredById: d.id, id: { not: p.id } }, data: { referredById: p.id } });
    // composite keys: move only rows the primary doesn't already have
    const have = new Set((await tx.leadProperty.findMany({ where: { leadId: p.id }, select: { propertyId: true } })).map((x) => x.propertyId));
    for (const lp of await tx.leadProperty.findMany({ where: { leadId: d.id } })) {
      if (!have.has(lp.propertyId)) await tx.leadProperty.create({ data: { ...lp, leadId: p.id } });
    }
    const seqs = new Set((await tx.sequenceEnrollment.findMany({ where: { leadId: p.id }, select: { sequenceId: true } })).map((x) => x.sequenceId));
    await tx.sequenceEnrollment.deleteMany({ where: { leadId: d.id, sequenceId: { in: [...seqs] } } });
    await tx.sequenceEnrollment.updateMany(move);
    await tx.duplicateSuggestion.deleteMany({ where: { OR: [{ leadAId: d.id }, { leadBId: d.id }] } });
    await tx.lead.delete({ where: { id: d.id } });
    const later = ORDER.indexOf(dd.stage) > ORDER.indexOf(pp.stage) ? dd : pp;
    await tx.lead.update({
      where: { id: p.id },
      data: {
        phone: pp.phone ?? dd.phone,
        phoneNormalized: pp.phoneNormalized ?? dd.phoneNormalized,
        email: pp.email ?? dd.email,
        budgetMin: pp.budgetMin ?? dd.budgetMin,
        budgetMax: pp.budgetMax ?? dd.budgetMax,
        intent: pp.intent ?? dd.intent,
        bedrooms: pp.bedrooms ?? dd.bedrooms,
        timeline: pp.timeline ?? dd.timeline,
        needsLoan: pp.needsLoan ?? dd.needsLoan,
        language: pp.language ?? dd.language,
        notes: [pp.notes, dd.notes].filter(Boolean).join("\n---\n") || null,
        locations: Array.from(new Set([...pp.locations, ...dd.locations])),
        propertyTypes: Array.from(new Set([...pp.propertyTypes, ...dd.propertyTypes])),
        tags: Array.from(new Set([...pp.tags, ...dd.tags])),
        heatScore: pp.heatScore + dd.heatScore,
        // keep the furthest-along deal: a won or booked duplicate must not lose its revenue
        stage: later.stage,
        dealValue: pp.dealValue ?? dd.dealValue,
        lostReason: later.stage === "CLOSED_LOST" ? later.lostReason : pp.lostReason,
        assignedToId: pp.assignedToId ?? dd.assignedToId,
        partnerId: pp.partnerId ?? dd.partnerId,
        referredById: pp.referredById ?? (dd.referredById !== p.id ? dd.referredById : null),
        legalHoldUntil: [pp.legalHoldUntil, dd.legalHoldUntil].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null,
        // most restrictive consent wins
        doNotContact: pp.doNotContact || dd.doNotContact,
        consentCall: pp.consentCall && dd.consentCall,
        consentWhatsapp: pp.consentWhatsapp && dd.consentWhatsapp,
        consentSms: pp.consentSms && dd.consentSms,
        consentEmail: pp.consentEmail && dd.consentEmail,
      },
    });
  });
  await logActivity({ organizationId, leadId: p.id, userId: actor.type === "user" ? actor.id : null, type: "system", title: `Merged duplicate “${d.name}” into this lead` });
  await audit(organizationId, actor, "lead.merge", { type: "lead", id: p.id }, { mergedId: d.id, mergedName: d.name, mergedPhone: d.phoneNormalized });
  await rescore(p.id);
  return p.id;
}
