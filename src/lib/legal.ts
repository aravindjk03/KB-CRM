import type { Prisma, User } from "@prisma/client";
import { LEGAL_VERSION } from "./company";
import { clientIp } from "./ratelimit";

/**
 * What each tick box names, so the evidence matches what the person saw. Owners and admins accept for the
 * agency (the Terms bring in the acceptable use policy); other staff accept only what applies to users.
 */
export const acceptedDocuments = (user: Pick<User, "role">) => (user.role === "OWNER" || user.role === "ADMIN" ? ["terms", "dpa", "privacy"] : ["terms", "acceptable-use", "privacy"]);

export const ACCEPT_ERROR = "To continue, please tick the box to accept the Terms of Service and the other documents named beside it.";

export const needsAcceptance = (user: Pick<User, "termsVersion">) => user.termsVersion !== LEGAL_VERSION;

/**
 * Stores the evidence row and marks the user, in the caller's transaction. Rows are only ever added:
 * together with the version they show who agreed to what, when and from where (IT Act 2000, s.10A).
 */
export async function recordAcceptance(tx: Prisma.TransactionClient, user: Pick<User, "id" | "organizationId" | "email" | "role">, req: Request, method: "signup" | "in_app") {
  const ip = clientIp(req);
  await tx.legalAcceptance.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      userEmail: user.email,
      version: LEGAL_VERSION,
      documents: acceptedDocuments(user),
      method,
      ip: ip === "unknown" ? null : ip.slice(0, 64),
      userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  await tx.user.update({ where: { id: user.id }, data: { termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() } });
}
