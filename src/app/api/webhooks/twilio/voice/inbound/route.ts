import { db } from "@/lib/db";
import { formParams, twiml, validTwilioRequest, xml } from "@/lib/providers/twilio";
import { routeInbound } from "@/lib/inbound";
import { normalizePhone } from "@/lib/phone";
import { createLead } from "@/lib/leads";
import { createInboundCall, voiceStep } from "@/lib/voice";
import { appUrl } from "@/lib/settings";
import { safely } from "@/lib/api";

/** Configure this as the "A call comes in" webhook on your Twilio number. */
export const POST = safely(async (req: Request) => {
  const params = await formParams(req);
  const org = (await routeInbound(params.To || "", params.From || ""))?.org ?? null;
  const r = twiml();
  if (!org || !validTwilioRequest(org, req.headers.get("x-twilio-signature"), appUrl("/api/webhooks/twilio/voice/inbound"), params)) {
    r.say("Sorry, this number is not configured.");
    r.hangup();
    return xml(r.toString());
  }
  const phone = normalizePhone(params.From);
  let lead = phone ? await db.lead.findFirst({ where: { organizationId: org.id, phoneNormalized: phone } }) : null;
  if (!lead) {
    lead = (await createLead(org, { name: params.CallerName || "Unknown caller", phone: params.From, source: "inbound_call" }, { skipAutomation: true })).lead;
  }
  const call = await createInboundCall(org, lead, params.CallSid);
  return xml(await voiceStep(call.id, "start", params));
});
