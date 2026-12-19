import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { secretStatus, updateSecrets } from "@/lib/settings";

const s = z.string().max(500).optional();
const schema = z.object({ twilioAccountSid: s, twilioAuthToken: s, anthropicApiKey: s, smtpUrl: s, facebookPageToken: s, facebookVerifyToken: s, oidcClientSecret: s }).strict();

/** Write-only: values are encrypted at rest and never returned to the browser. */
export const PATCH = route("admin", async (req, user) => {
  await updateSecrets(user.organizationId, await body(req, schema));
  const org = await db.organization.findUniqueOrThrow({ where: { id: user.organizationId } });
  return json({ status: secretStatus(org) });
});
