import { db } from "@/lib/db";
import { formParams, twiml, validTwilioRequest, xml } from "@/lib/providers/twilio";
import { voiceStep } from "@/lib/voice";
import { safely } from "@/lib/api";
import { currentRequestId, logError } from "@/lib/log";

type Ctx = { params: Promise<{ callId: string }> };

export const POST = safely(async (req: Request, ctx: Ctx) => {
  const { callId } = await ctx.params;
  const url = new URL(req.url);
  const params = await formParams(req);
  const call = await db.call.findUnique({ where: { id: callId }, include: { organization: true } });
  if (!call || !validTwilioRequest(call.organization, req.headers.get("x-twilio-signature"), publicUrl(req), params)) {
    const r = twiml();
    r.hangup();
    return xml(r.toString());
  }
  if (params.CallSid && !call.providerSid) await db.call.update({ where: { id: callId }, data: { providerSid: params.CallSid } });
  const step = url.searchParams.get("step") || "start";
  try {
    return xml(await voiceStep(callId, step, { ...params, __silent: url.searchParams.get("silent") || "0" }));
  } catch (e) {
    // Never leave a live caller with Twilio's "application error": apologise, promise a callback, keep it.
    logError("voice.step_failed", e, { requestId: await currentRequestId(), step, callId });
    try {
      const lead = call.leadId ? await db.lead.findFirst({ where: { id: call.leadId, organizationId: call.organizationId } }) : null;
      if (lead) {
        await db.task.create({ data: { organizationId: call.organizationId, leadId: lead.id, userId: lead.assignedToId, title: `Call back ${lead.name} (AI call hit a technical problem)`, dueAt: new Date(Date.now() + 3600_000) } });
      }
      await db.call.update({ where: { id: callId }, data: { outcome: "callback" } });
    } catch {
      /* already logged above; the TwiML below matters more */
    }
    const r = twiml();
    r.say("Sorry, we're having a technical problem. One of our consultants will call you back within the hour. Thank you!");
    r.hangup();
    return xml(r.toString());
  }
});

/** Twilio signs the public URL; behind proxies req.url may differ, so rebuild from APP_URL. */
function publicUrl(req: Request) {
  const u = new URL(req.url);
  const base = (process.env.APP_URL || u.origin).replace(/\/$/, "");
  return `${base}${u.pathname}${u.search}`;
}
