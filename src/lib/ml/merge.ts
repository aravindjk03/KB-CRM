/** Merges a duplicate lead into the primary one: moves all history, fills gaps, then deletes the duplicate. */
import { db } from "../db";
import { audit, type Actor } from "../audit";
import { logActivity } from "../activity";
import { rescore } from "../leads";
import { HttpError } from "../errors";

export async function mergeLeads(organizationId: string, primaryId: string, duplicateId: string, actor: Actor) {
  if (primaryId === duplicateId) throw new HttpError(400, "Cannot merge a lead into itself");
  const [p, d] = await Promise.all([
    db.lead.findFirst({ where: { id: primaryId, organizationId } }),
    db.lead.findFirst({ where: { id: duplicateId, organizationId } }),
  ]);
  if (!p || !d) throw new HttpError(404, "Lead not found");

  await db.$transaction(async (tx) => {
    const move = { where: { leadId: d.id }, data: { leadId: p.id } };
    await tx.activity.updateMany(move);
    await tx.task.updateMany(move);
    await tx.siteVisit.updateMany(move);
    await tx.call.updateMany(move);
    await tx.message.updateMany(move);
    await tx.trackingLink.updateMany(move);
    await tx.lead.updateMany({ where: { referredById: d.id }, data: { referredById: p.id } });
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
    await tx.lead.update({
      where: { id: p.id },
      data: {
        phone: p.phone ?? d.phone,
        phoneNormalized: p.phoneNormalized ?? d.phoneNormalized,
        email: p.email ?? d.email,
        budgetMin: p.budgetMin ?? d.budgetMin,
        budgetMax: p.budgetMax ?? d.budgetMax,
        intent: p.intent ?? d.intent,
        bedrooms: p.bedrooms ?? d.bedrooms,
        timeline: p.timeline ?? d.timeline,
        needsLoan: p.needsLoan ?? d.needsLoan,
        language: p.language ?? d.language,
        notes: [p.notes, d.notes].filter(Boolean).join("\n---\n") || null,
        locations: Array.from(new Set([...p.locations, ...d.locations])),
        propertyTypes: Array.from(new Set([...p.propertyTypes, ...d.propertyTypes])),
        tags: Array.from(new Set([...p.tags, ...d.tags])),
        heatScore: p.heatScore + d.heatScore,
        // most restrictive consent wins
        doNotContact: p.doNotContact || d.doNotContact,
        consentCall: p.consentCall && d.consentCall,
        consentWhatsapp: p.consentWhatsapp && d.consentWhatsapp,
        consentSms: p.consentSms && d.consentSms,
        consentEmail: p.consentEmail && d.consentEmail,
      },
    });
  });
  await logActivity({ organizationId, leadId: p.id, userId: actor.type === "user" ? actor.id : null, type: "system", title: `Merged duplicate “${d.name}” into this lead` });
  await audit(organizationId, actor, "lead.merge", { type: "lead", id: p.id }, { mergedId: d.id, mergedName: d.name, mergedPhone: d.phoneNormalized });
  await rescore(p.id);
  return p.id;
}
