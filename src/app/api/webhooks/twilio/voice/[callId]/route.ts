import { db } from "@/lib/db";
import { formParams, twiml, validTwilioRequest, xml } from "@/lib/providers/twilio";
import { voiceStep } from "@/lib/voice";

type Ctx = { params: Promise<{ callId: string }> };

export async function POST(req: Request, ctx: Ctx) {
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
  return xml(await voiceStep(callId, step, { ...params, __silent: url.searchParams.get("silent") || "0" }));
}

/** Twilio signs the public URL; behind proxies req.url may differ, so rebuild from APP_URL. */
function publicUrl(req: Request) {
  const u = new URL(req.url);
  const base = (process.env.APP_URL || u.origin).replace(/\/$/, "");
  return `${base}${u.pathname}${u.search}`;
}
