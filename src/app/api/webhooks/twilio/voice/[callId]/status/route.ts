import { db } from "@/lib/db";
import { formParams, validTwilioRequest } from "@/lib/providers/twilio";
import { handleCallStatus } from "@/lib/voice";
import { safely } from "@/lib/api";

type Ctx = { params: Promise<{ callId: string }> };

export const POST = safely(async (req: Request, ctx: Ctx) => {
  const { callId } = await ctx.params;
  const params = await formParams(req);
  const call = await db.call.findUnique({ where: { id: callId }, include: { organization: true } });
  const u = new URL(req.url);
  const url = `${(process.env.APP_URL || u.origin).replace(/\/$/, "")}${u.pathname}${u.search}`;
  if (!call || !validTwilioRequest(call.organization, req.headers.get("x-twilio-signature"), url, params)) return new Response("forbidden", { status: 403 });
  await handleCallStatus(callId, params);
  return new Response("ok");
});
