import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { priceIdFor, stripe } from "@/lib/billing";
import { appUrl } from "@/lib/settings";

export const POST = route("admin", async (req, user) => {
  const { plan } = await body(req, z.object({ plan: z.enum(["STARTER", "GROWTH", "ENTERPRISE"]) }));
  const price = priceIdFor(plan);
  if (!price) throw new HttpError(503, `Stripe price for ${plan} is not configured`);
  const s = stripe();
  let customer = user.organization.stripeCustomerId;
  if (!customer) {
    const c = await s.customers.create({ name: user.organization.name, email: user.email, metadata: { organizationId: user.organizationId } });
    customer = c.id;
    await db.organization.update({ where: { id: user.organizationId }, data: { stripeCustomerId: customer } });
  }
  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price, quantity: 1 }],
    success_url: appUrl("/app/settings?tab=billing&status=success"),
    cancel_url: appUrl("/app/settings?tab=billing"),
    metadata: { organizationId: user.organizationId, plan },
    subscription_data: { metadata: { organizationId: user.organizationId } },
  });
  return json({ url: session.url });
});
