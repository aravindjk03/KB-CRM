import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { LEGAL_VERSION } from "@/lib/company";
import { db } from "@/lib/db";
import { ACCEPT_ERROR, acceptedDocuments, needsAcceptance, recordAcceptance } from "@/lib/legal";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/** Records that a signed-in person (invited, SSO or existing) accepted the current legal documents. */
export const POST = route("user", async (req, user) => {
  await rateLimit(`legal:${user.id}`, 20, 3600);
  const { accept, version } = await body(req, z.object({ accept: z.boolean(), version: z.string().max(40) }));
  if (!accept) throw new HttpError(400, ACCEPT_ERROR);
  // They must agree to the version they were shown, not to one published while the page was open.
  if (version !== LEGAL_VERSION) throw new HttpError(409, "The legal documents were updated. Reload the page to see the current version.");
  if (needsAcceptance(user)) {
    await db.$transaction((tx) => recordAcceptance(tx, user, req, "in_app"));
    await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "legal.accept", { type: "user", id: user.id }, { version, documents: acceptedDocuments(user), method: "in_app" }, clientIp(req));
  }
  return json({ ok: true, version });
});
