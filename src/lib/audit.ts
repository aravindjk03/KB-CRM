import type { Prisma } from "@prisma/client";
import { db } from "./db";

export type Actor = { type: "user" | "customer" | "system" | "api"; id?: string | null; label?: string | null };

/** Append-only audit trail. Never throws: auditing must not break the action being audited. */
export async function audit(
  organizationId: string,
  actor: Actor,
  action: string,
  target?: { type: string; id: string } | null,
  meta?: Prisma.InputJsonValue,
  ip?: string | null,
) {
  try {
    await db.auditLog.create({
      data: {
        organizationId,
        actorType: actor.type,
        actorId: actor.id ?? null,
        actorLabel: actor.label ?? null,
        action,
        targetType: target?.type ?? null,
        targetId: target?.id ?? null,
        meta: meta ?? undefined,
        ip: ip ?? null,
      },
    });
  } catch (e) {
    console.error("[audit] failed to record", action, e);
  }
}
