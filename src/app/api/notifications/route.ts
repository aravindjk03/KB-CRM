import { route, json } from "@/lib/api";
import { db } from "@/lib/db";

export const GET = route("user", async (_req, user) => {
  const items = await db.notification.findMany({ where: { organizationId: user.organizationId, userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 });
  return json({ items, unread: items.filter((i) => !i.read).length });
});

export const PATCH = route("user", async (_req, user) => {
  await db.notification.updateMany({ where: { organizationId: user.organizationId, userId: user.id, read: false }, data: { read: true } });
  return json({ ok: true });
});
