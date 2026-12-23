import { z } from "zod";
import { timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { body, errorResponse, json, HttpError } from "@/lib/api";
import { exportLead, requestDeletion } from "@/lib/privacy";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { sha256 } from "@/lib/crypto";

/** Step 2: verify the code, then download (PDF/CSV) or delete. */
export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const ip = clientIp(req);
    await rateLimit(`privacy-verify:${ip}`, 20, 3600);
    const input = await body(req, z.object({ requestId: z.string().max(40), code: z.string().regex(/^\d{6}$/), format: z.enum(["pdf", "csv"]).optional() }));
    const org = await db.organization.findUnique({ where: { slug: (await ctx.params).slug } });
    if (!org) throw new HttpError(404, "Unknown agency");
    const r = await db.dataRequest.findFirst({ where: { id: input.requestId, organizationId: org.id, channel: "self_service" } });
    const invalid = new HttpError(400, "Invalid or expired code");
    if (!r || !r.otpHash || !r.otpExpiresAt || r.otpExpiresAt < new Date() || r.attempts >= 5 || r.status !== "pending") throw invalid;
    // Atomic: parallel guesses can't all slip under the 5-attempt limit.
    const slot = await db.dataRequest.updateMany({ where: { id: r.id, status: "pending", attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } });
    if (slot.count !== 1) throw invalid;
    const a = Buffer.from(sha256(`${input.code}:${org.id}`));
    const b = Buffer.from(r.otpHash);
    if (a.length !== b.length || !timingSafeEqual(a, b) || !r.leadId) throw invalid;
    // Single use, even under concurrency: only one request can flip pending → verified.
    const won = await db.dataRequest.updateMany({ where: { id: r.id, status: "pending", otpHash: r.otpHash }, data: { status: "verified", verifiedAt: new Date(), otpHash: null } });
    if (won.count !== 1) throw invalid;
    const actor = { type: "customer" as const, id: r.leadId, label: "verified customer" };
    if (r.type === "export") {
      const file = await exportLead(org, r.leadId, input.format ?? "pdf", actor, ip);
      if (!file) throw invalid;
      await db.dataRequest.update({ where: { id: r.id }, data: { status: "completed", completedAt: new Date() } });
      return new Response(new Uint8Array(file.body), {
        headers: { "Content-Type": file.contentType, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`, "Cache-Control": "no-store" },
      });
    }
    const res = await requestDeletion(org, r.leadId, actor, "self_service", ip);
    await db.dataRequest.update({ where: { id: r.id }, data: { status: res?.status === "on_hold" ? "on_hold" : "completed", completedAt: new Date() } });
    return json(res?.status === "on_hold"
      ? { status: "on_hold", until: res.until, message: "You have a completed purchase with us, so the law requires us to keep the transaction records until the date shown. We've stopped all marketing and will delete your personal data automatically on that date." }
      : { status: "completed", message: "Your personal data has been deleted." });
  } catch (e) {
    return errorResponse(e);
  }
}
