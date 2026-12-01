import type { Prisma } from "@prisma/client";
import { db } from "./db";

export async function logActivity(a: {
  organizationId: string;
  leadId?: string | null;
  userId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  meta?: Prisma.InputJsonValue;
}) {
  return db.activity.create({ data: { ...a, leadId: a.leadId ?? null, userId: a.userId ?? null } });
}

export async function notify(n: { organizationId: string; userId?: string | null; title: string; body?: string; link?: string }) {
  return db.notification.create({ data: { ...n, userId: n.userId ?? null } });
}

/** Notify a lead's agent, or all managers when unassigned. */
export async function notifyLeadOwner(lead: { id: string; organizationId: string; assignedToId: string | null }, title: string, body?: string) {
  const link = `/app/leads/${lead.id}`;
  if (lead.assignedToId) return notify({ organizationId: lead.organizationId, userId: lead.assignedToId, title, body, link });
  const managers = await db.user.findMany({
    where: { organizationId: lead.organizationId, active: true, role: { in: ["OWNER", "ADMIN", "MANAGER"] } },
    select: { id: true },
  });
  await Promise.all(managers.map((m) => notify({ organizationId: lead.organizationId, userId: m.id, title, body, link })));
}
