import type { LeadStage } from "@prisma/client";
import { db } from "./db";
import { normalizePhone } from "./phone";
import { ruleScore } from "./scoring";
import { appUrl } from "./settings";

/** Marks sample listings: they are kept out of the sitemap. */
export const DEMO_DESCRIPTION = "Demo listing. Edit it or delete it.";

/** Bundled illustrations, in the order of DEMO_PROPERTIES. */
const DEMO_IMAGES = ["tower", "villa", "midrise", "lake", "office", "plot"];

/** Default nurture sequences every new agency gets (editable in Automations). */
export const DEFAULT_SEQUENCES = [
  {
    name: "New lead nurture (14 days)",
    trigger: "lead_created",
    steps: [
      { delayMinutes: 60 * 24, channel: "WHATSAPP", template: "Hi {{name}}, did you get a chance to look at the homes we shared? Tell me your must-haves and I'll shortlist the best 3 for you. {{link}}", aiPersonalize: true },
      { delayMinutes: 60 * 24 * 2, channel: "EMAIL", subject: "{{name}}, 3 homes picked for you", template: "Hi {{name}},\n\nBased on what you're looking for, here are this week's best matches: {{link}}\n\nWant to see any of them in person? Just reply and we'll book a visit.\n\n{{agency}}", aiPersonalize: false },
      { delayMinutes: 60 * 24 * 4, channel: "WHATSAPP", template: "Hi {{name}}, weekend site visits are filling up fast. Shall I reserve a slot for you this Saturday or Sunday?", aiPersonalize: true },
      { delayMinutes: 60 * 24 * 7, channel: "WHATSAPP", template: "Hi {{name}}, still house hunting? Prices in your preferred area have moved recently — I can send you a quick market update. Reply YES.", aiPersonalize: true },
    ],
  },
  {
    name: "Couldn't reach by phone",
    trigger: "no_answer",
    steps: [
      { delayMinutes: 30, channel: "WHATSAPP", template: "Hi {{name}}, we tried calling a few times. What's a good time for a quick 2-minute chat? You can also browse here: {{link}}", aiPersonalize: false },
      { delayMinutes: 60 * 24 * 2, channel: "SMS", template: "{{agency}}: Hi {{name}}, reply CALL and we'll ring you at a time that suits you.", aiPersonalize: false },
    ],
  },
  {
    name: "Lost-lead win-back (90 days)",
    trigger: "lost",
    steps: [
      { delayMinutes: 60 * 24 * 30, channel: "WHATSAPP", template: "Hi {{name}}, it's {{agency}}. New listings have come in since we last spoke — want me to send the ones that fit your budget?", aiPersonalize: true },
      { delayMinutes: 60 * 24 * 60, channel: "WHATSAPP", template: "Hi {{name}}, quick check-in from {{agency}}. If your plans have changed, we're here to help — even if it's renting or investing. {{link}}", aiPersonalize: true },
    ],
  },
];

const DEMO_PROPERTIES = [
  { title: "Skyline Residency 3BHK", propertyType: "apartment", listingType: "SALE", price: 12500000, areaSqft: 1650, bedrooms: 3, bathrooms: 3, locality: "Whitefield", city: "Bengaluru", amenities: ["Pool", "Gym", "Clubhouse", "Covered parking", "24x7 security"] },
  { title: "Green Meadows Villa", propertyType: "villa", listingType: "SALE", price: 32000000, areaSqft: 3200, bedrooms: 4, bathrooms: 5, locality: "Sarjapur Road", city: "Bengaluru", amenities: ["Private garden", "Home theatre", "Solar power", "Gated community"] },
  { title: "Urban Nest 2BHK", propertyType: "apartment", listingType: "SALE", price: 7800000, areaSqft: 1150, bedrooms: 2, bathrooms: 2, locality: "HSR Layout", city: "Bengaluru", amenities: ["Gym", "Power backup", "Lift", "Kids play area"] },
  { title: "Lakeview 2BHK for rent", propertyType: "apartment", listingType: "RENT", price: 38000, areaSqft: 1200, bedrooms: 2, bathrooms: 2, locality: "Bellandur", city: "Bengaluru", amenities: ["Lake view", "Semi-furnished", "Pool"] },
  { title: "Tech Park Office Floor", propertyType: "office", listingType: "RENT", price: 450000, areaSqft: 6000, bedrooms: null, bathrooms: 4, locality: "Outer Ring Road", city: "Bengaluru", amenities: ["Plug and play", "Cafeteria", "100% power backup"] },
  { title: "Corner Plot 2400 sqft", propertyType: "plot", listingType: "SALE", price: 9600000, areaSqft: 2400, bedrooms: null, bathrooms: null, locality: "Devanahalli", city: "Bengaluru", amenities: ["BMRDA approved", "Corner plot", "Near airport"] },
] as const;

const DEMO_LEADS: { name: string; phone: string; email?: string; source: string; stage: LeadStage; budgetMax?: number; locations: string[]; bedrooms?: number; intent: string; timeline?: string; heat?: number }[] = [
  { name: "Rahul Verma", phone: "9876500001", email: "rahul.v@example.com", source: "website", stage: "NEW", budgetMax: 13000000, locations: ["Whitefield"], bedrooms: 3, intent: "buy", timeline: "immediate", heat: 4 },
  { name: "Ananya Iyer", phone: "9876500002", source: "facebook", stage: "CONTACTED", budgetMax: 8000000, locations: ["HSR Layout"], bedrooms: 2, intent: "buy", timeline: "1-3 months" },
  { name: "Mohammed Faisal", phone: "9876500003", source: "portal:99acres", stage: "QUALIFIED", budgetMax: 35000000, locations: ["Sarjapur Road"], bedrooms: 4, intent: "buy", timeline: "1-3 months", heat: 2 },
  { name: "Sneha Kapoor", phone: "9876500004", email: "sneha.k@example.com", source: "referral", stage: "VISIT_SCHEDULED", budgetMax: 40000, locations: ["Bellandur"], bedrooms: 2, intent: "rent", timeline: "immediate" },
  { name: "Vikram Rao", phone: "9876500005", source: "walkin", stage: "NEGOTIATION", budgetMax: 12000000, locations: ["Whitefield"], bedrooms: 3, intent: "buy", timeline: "immediate", heat: 6 },
  { name: "Priya Nair", phone: "9876500006", source: "whatsapp", stage: "CLOSED_LOST", budgetMax: 7000000, locations: ["HSR Layout"], bedrooms: 2, intent: "buy", timeline: "exploring" },
  { name: "Arjun Mehta", phone: "9876500007", email: "arjun@example.com", source: "partner", stage: "CLOSED_WON", budgetMax: 10000000, locations: ["Devanahalli"], intent: "invest", timeline: "immediate" },
];

export async function seedOrganization(organizationId: string, ownerId: string, opts: { demo: boolean }) {
  for (const s of DEFAULT_SEQUENCES) {
    await db.sequence.create({ data: { organizationId, name: s.name, trigger: s.trigger, steps: s.steps } });
  }
  if (!opts.demo) return;

  const owner = await db.propertyOwner.create({ data: { organizationId, name: "Demo Owner (Mr. Shah)", phone: "+919876511111" } });
  const props = [];
  for (const [i, p] of DEMO_PROPERTIES.entries()) {
    props.push(
      await db.property.create({
        data: {
          organizationId,
          ...p,
          amenities: [...p.amenities],
          ownerId: i < 2 ? owner.id : null,
          description: DEMO_DESCRIPTION,
          images: [appUrl(`/demo/${DEMO_IMAGES[i % DEMO_IMAGES.length]}.jpg`)],
        },
      }),
    );
  }
  const partner = await db.channelPartner.create({ data: { organizationId, name: "Demo Broker (Sai Realty)", company: "Sai Realty", phone: "+919876522222", commissionPct: 1.5 } });

  for (const [i, l] of DEMO_LEADS.entries()) {
    const data = {
      organizationId,
      name: l.name,
      phone: l.phone,
      phoneNormalized: normalizePhone(l.phone),
      email: l.email ?? null,
      source: l.source,
      stage: l.stage,
      budgetMax: l.budgetMax ?? null,
      locations: l.locations,
      bedrooms: l.bedrooms ?? null,
      intent: l.intent,
      timeline: l.timeline ?? null,
      heatScore: l.heat ?? 0,
      assignedToId: ownerId,
      partnerId: l.source === "partner" ? partner.id : null,
      tags: ["demo"],
      // demo data must never be auto-contacted
      doNotContact: true,
      lastContactedAt: i % 2 ? new Date(Date.now() - i * 86400_000) : null,
      dealValue: l.stage === "CLOSED_WON" ? 9600000 : null,
      createdAt: new Date(Date.now() - (i + 1) * 2 * 86400_000),
    };
    const { score, reasons } = ruleScore({ ...data, doNotContact: false } as never);
    const lead = await db.lead.create({ data: { ...data, score, scoreReason: reasons.join(", ") } });
    await db.activity.create({ data: { organizationId, leadId: lead.id, type: "system", title: `Lead created from ${l.source} (demo)` } });
    const match = props.find((p) => l.locations.includes(p.locality));
    if (match) await db.leadProperty.create({ data: { leadId: lead.id, propertyId: match.id, matchScore: 85, status: "sent" } });
    if (l.stage === "VISIT_SCHEDULED" && match) {
      await db.siteVisit.create({ data: { organizationId, leadId: lead.id, propertyId: match.id, agentId: ownerId, scheduledAt: new Date(Date.now() + 26 * 3600_000) } });
    }
  }
  await db.task.create({ data: { organizationId, userId: ownerId, title: "Connect Twilio & WhatsApp in Settings, under Integrations", dueAt: new Date(Date.now() + 86400_000) } });
  await db.task.create({ data: { organizationId, userId: ownerId, title: "Add the lead-capture widget to your website (Settings, under Website & API)", dueAt: new Date(Date.now() + 2 * 86400_000) } });
}
