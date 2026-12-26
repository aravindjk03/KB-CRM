import type Stripe from "stripe";
import { db } from "@/lib/db";
import { planForPrice, stripe } from "@/lib/billing";
import { safely } from "@/lib/api";

export const POST = safely(async (req: Request) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("not configured", { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") || "", secret);
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  if (event.type.startsWith("customer.subscription.")) {
    const sub = event.data.object as Stripe.Subscription;
    const orgId = sub.metadata.organizationId;
    const priceId = sub.items.data[0]?.price.id;
    const plan = priceId ? planForPrice(priceId) : null;
    const deleted = event.type === "customer.subscription.deleted";
    const where = orgId ? { id: orgId } : { stripeCustomerId: String(sub.customer) };
    await db.organization.updateMany({
      where,
      data: {
        stripeSubscriptionId: sub.id,
        subscriptionStatus: deleted ? "canceled" : sub.status,
        ...(plan && !deleted ? { plan } : {}),
      },
    });
  }
  return new Response("ok");
});
