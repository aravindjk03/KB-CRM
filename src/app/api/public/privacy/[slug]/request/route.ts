import { z } from "zod";
import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { findLeadByContact, otpCode } from "@/lib/privacy";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { sha256 } from "@/lib/crypto";
import { sendSms, sendWhatsapp } from "@/lib/providers/twilio";
import { countryCodeFor, normalizePhone } from "@/lib/phone";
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
    const org = await db.organization.findUnique({ where: { slug: (await ctx.params).slug } });
    if (!org) throw new HttpError(404, "Unknown agency");
    // Normalise before limiting, so "+91 98…", "098…" and "9198…" share one bucket.
    const contactKey = contact.includes("@") ? contact.toLowerCase() : normalizePhone(contact, countryCodeFor(org)) ?? contact;
    await rateLimit(`privacy-contact:${org.id}:${contactKey}`, 3, 3600);
    const lead = await findLeadByContact(org.id, contact);
    const code = otpCode();
    const reqRow = await db.dataRequest.create({
      data: { organizationId: org.id, leadId: lead?.id ?? null, type, channel: "self_service", contact: sha256(contact.toLowerCase()), otpHash: sha256(`${code}:${org.id}`), otpExpiresAt: new Date(Date.now() + 10 * 60_000) },
    });
    if (lead) {
      const text = `${org.name}: your verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this message.`;
      const viaPhone = !contact.includes("@");
      // Sent straight through the provider: one-time codes are never stored in the message log and
      // never queued for a delayed retry (a code that arrives after it expires is useless).
      let delivered: string | null = null;
      const errors: string[] = [];
      const attempt = async (channel: string, fn: () => Promise<unknown>) => {
        if (delivered) return;
        try {
          await fn();
          delivered = channel;
        } catch (e) {
          errors.push(`${channel}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
        }
      };
      if (viaPhone && lead.phoneNormalized) {
        await attempt("whatsapp", () => sendWhatsapp(org, lead.phoneNormalized!, text));
        await attempt("sms", () => sendSms(org, lead.phoneNormalized!, text));
      } else if (lead.email) {
        await attempt("email", () => sendEmail(org, lead.email!, `${org.name} — verification code`, text));
      }
      if (!delivered) console.warn(`[privacy] verification code for org ${org.id} request ${reqRow.id} could not be delivered: ${errors.join("; ")}`);
      await audit(org.id, { type: "customer", id: lead.id }, "privacy.otp_sent", { type: "lead", id: lead.id }, { requestId: reqRow.id, type, delivered, ...(errors.length ? { errors } : {}) }, ip);
    }
    return json({ requestId: reqRow.id, message: "If we hold data for this contact, a 6-digit code has been sent to it." });
  } catch (e) {
    return errorResponse(e);
  }
}
