import Stripe from "stripe";
import type { Organization, Plan } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";

/**
 * Two deployment modes:
 *  - SaaS (BILLING_ENABLED=true): agencies sign up, get a 14-day trial, then subscribe via Stripe.
 *  - Self-hosted / white-label (BILLING_ENABLED=false): everything unlocked, no limits.
 */
export const billingEnabled = () => process.env.BILLING_ENABLED === "true";

export type PlanDef = {
  id: Plan;
  name: string;
  priceMonthly: { INR: number; USD: number };
  users: number;
  leadsPerMonth: number;
  aiCallsPerMonth: number;
  features: string[];
  stripePriceEnv?: string;
};

export const PLANS: PlanDef[] = [
  {
    id: "STARTER",
    name: "Starter",
    priceMonthly: { INR: 2999, USD: 49 },
    users: 3,
    leadsPerMonth: 500,
    aiCallsPerMonth: 100,
    features: ["Lead capture & pipeline", "WhatsApp + SMS + email automation", "AI lead scoring", "Website widget & API"],
    stripePriceEnv: "STRIPE_PRICE_STARTER",
  },
  {
    id: "GROWTH",
    name: "Growth",
    priceMonthly: { INR: 7999, USD: 129 },
    users: 15,
    leadsPerMonth: 5000,
    aiCallsPerMonth: 1000,
    features: [
      "Everything in Starter",
      "AI voice agent calls",
      "WhatsApp AI assistant",
      "Intent alerts & old-lead revival",
      "Partner & owner portals",
    ],
    stripePriceEnv: "STRIPE_PRICE_GROWTH",
  },
  {
    id: "ENTERPRISE",
    name: "Enterprise",
    priceMonthly: { INR: 19999, USD: 299 },
    users: 1000,
    leadsPerMonth: 100000,
    aiCallsPerMonth: 10000,
    features: ["Everything in Growth", "Multi-branch & unlimited users", "Bring your own Twilio/AI keys", "Priority support, SLA by agreement"],
    stripePriceEnv: "STRIPE_PRICE_ENTERPRISE",
  },
];

const TRIAL_LIMITS = { users: 5, leadsPerMonth: 300, aiCallsPerMonth: 50 };

export function planLimits(org: Pick<Organization, "plan">) {
  if (!billingEnabled() || org.plan === "SELF_HOSTED") return { users: Infinity, leadsPerMonth: Infinity, aiCallsPerMonth: Infinity };
  if (org.plan === "TRIAL") return TRIAL_LIMITS;
  const p = PLANS.find((x) => x.id === org.plan)!;
  return { users: p.users, leadsPerMonth: p.leadsPerMonth, aiCallsPerMonth: p.aiCallsPerMonth };
}

export function subscriptionActive(org: Organization): boolean {
  if (!billingEnabled() || org.plan === "SELF_HOSTED") return true;
  if (org.plan === "TRIAL") return !org.trialEndsAt || org.trialEndsAt > new Date();
  return ["active", "trialing", "past_due"].includes(org.subscriptionStatus ?? "");
}

export async function usage(orgId: string) {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [users, leads, aiCalls] = await Promise.all([
    db.user.count({ where: { organizationId: orgId, active: true } }),
    db.lead.count({ where: { organizationId: orgId, createdAt: { gte: monthStart } } }),
    // Only calls that actually reached Twilio count: retries after an outage must not burn quota
    db.call.count({ where: { organizationId: orgId, mode: "ai", createdAt: { gte: monthStart }, status: { notIn: ["failed", "queued"] } } }),
  ]);
  return { users, leads, aiCalls };
}

export async function checkLimit(org: Organization, kind: "users" | "leads" | "aiCalls") {
  if (!subscriptionActive(org)) throw new HttpError(402, "Subscription inactive — please choose a plan in Settings, under Billing");
  const limits = planLimits(org);
  if (limits.users === Infinity) return;
  const u = await usage(org.id);
  const over =
    (kind === "users" && u.users >= limits.users) ||
    (kind === "leads" && u.leads >= limits.leadsPerMonth) ||
    (kind === "aiCalls" && u.aiCalls >= limits.aiCallsPerMonth);
  if (over) throw new HttpError(402, `Plan limit reached for ${kind}. Upgrade in Settings, under Billing.`);
}

let stripeClient: Stripe | null = null;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new HttpError(503, "Stripe is not configured (STRIPE_SECRET_KEY)");
  stripeClient ??= new Stripe(key);
  return stripeClient;
}

export function priceIdFor(plan: Plan): string | undefined {
  const def = PLANS.find((p) => p.id === plan);
  return def?.stripePriceEnv ? process.env[def.stripePriceEnv] : undefined;
}

export function planForPrice(priceId: string): Plan | null {
  return PLANS.find((p) => p.stripePriceEnv && process.env[p.stripePriceEnv] === priceId)?.id ?? null;
}
