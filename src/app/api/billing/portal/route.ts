import { route, json, HttpError } from "@/lib/api";
import { stripe } from "@/lib/billing";
import { appUrl } from "@/lib/settings";

export const POST = route("admin", async (_req, user) => {
  if (!user.organization.stripeCustomerId) throw new HttpError(400, "No subscription yet");
  const session = await stripe().billingPortal.sessions.create({ customer: user.organization.stripeCustomerId, return_url: appUrl("/app/settings?tab=billing") });
  return json({ url: session.url });
});
