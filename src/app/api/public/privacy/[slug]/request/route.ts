import { z } from "zod";
import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { findLeadByContact, otpCode } from "@/lib/privacy";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { sha256 } from "@/lib/crypto";
import { sendToLead } from "@/lib/messaging";
import { sendEmail } from "@/lib/providers/email";
import { audit } from "@/lib/audit";

/**
 * Step 1 of self-service data rights: the customer enters their phone or email and receives a 6-digit code.
 * The response is identical whether or not we hold data (no enumeration).
 */
export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const ip = clientIp(req);
    await rateLimit(`privacy-req:${ip}`, 5, 3600);
    const { contact, type } = await body(req, z.object({ contact: z.string().trim().min(5).max(200), type: z.enum(["export", "delete"]) }));
    await rateLimit(`privacy-contact:${contact.toLowerCase()}`, 3, 3600);
    const org = await db.organization.findUnique({ where: { slug: (await ctx.params).slug } });
    if (!org) throw new HttpError(404, "Unknown agency");
    const lead = await findLeadByContact(org.id, contact);
    const code = otpCode();
    const reqRow = await db.dataRequest.create({
      data: { organizationId: org.id, leadId: lead?.id ?? null, type, channel: "self_service", contact: sha256(contact.toLowerCase()), otpHash: sha256(`${code}:${org.id}`), otpExpiresAt: new Date(Date.now() + 10 * 60_000) },
    });
    if (lead) {
      const text = `${org.name}: your verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this message.`;
      const viaPhone = !contact.includes("@");
      // Delivery is best-effort; the code is never returned in the response
      if (viaPhone) {
        const r = await sendToLead(org, { ...lead, consentWhatsapp: true, consentSms: true, doNotContact: false }, "WHATSAPP", text);
        if (!r.ok) await sendToLead(org, { ...lead, consentSms: true, doNotContact: false }, "SMS", text);
      } else if (lead.email) {
        await sendEmail(org, lead.email, `${org.name} — verification code`, text).catch(() => {});
      }
      await audit(org.id, { type: "customer", id: lead.id }, "privacy.otp_sent", { type: "lead", id: lead.id }, { requestId: reqRow.id, type }, ip);
    }
    return json({ requestId: reqRow.id, message: "If we hold data for this contact, a 6-digit code has been sent to it." });
  } catch (e) {
    return errorResponse(e);
  }
}
