import type { Lead, Property } from "@prisma/client";

/** 0-100 match between a lead's requirements and a property. */
export function matchScore(lead: Lead, p: Property): number {
  if (p.status !== "AVAILABLE") return 0;
  let score = 0;
  let weight = 0;

  // Intent vs listing type
  if (lead.intent) {
    weight += 20;
    const wantsRent = lead.intent === "rent";
    if ((wantsRent && p.listingType === "RENT") || (!wantsRent && p.listingType === "SALE")) score += 20;
    else return 0;
  }
  // Budget
  if (lead.budgetMax || lead.budgetMin) {
    weight += 35;
    const max = lead.budgetMax ?? Infinity;
    const min = lead.budgetMin ?? 0;
    if (p.price <= max && p.price >= min * 0.8) score += 35;
    else if (p.price <= max * 1.1) score += 18; // slightly above budget: still worth showing
  }
  // Location
  if (lead.locations.length) {
    weight += 30;
    const loc = `${p.locality} ${p.city}`.toLowerCase();
    if (lead.locations.some((l) => loc.includes(l.toLowerCase()))) score += 30;
  }
  // Type / bedrooms
  if (lead.propertyTypes.length) {
    weight += 10;
    if (lead.propertyTypes.some((t) => t.toLowerCase() === p.propertyType.toLowerCase())) score += 10;
  }
  if (lead.bedrooms) {
    weight += 10;
    if (p.bedrooms === lead.bedrooms) score += 10;
    else if (p.bedrooms && Math.abs(p.bedrooms - lead.bedrooms) === 1) score += 4;
  }
  if (weight === 0) return 0;
  return Math.round((score / weight) * 100);
}
