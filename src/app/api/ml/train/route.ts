import { route, json } from "@/lib/api";
import { trainAll } from "@/lib/ml/automate";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";

/** Retrain this agency's offline models now (normally nightly). Seconds of CPU, no tokens. */
export const POST = route("manager", async (_req, user) => {
  await rateLimit(`train:${user.organizationId}`, 6, 3600);
  const r = await trainAll(user.organization);
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "ml.retrain", null, { ms: r.ms });
  return json(r);
});
