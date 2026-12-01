import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { createLead, leadInput } from "@/lib/leads";
import type { Prisma } from "@prisma/client";
import { parseStage } from "@/lib/validators";

export const GET = route("user", async (req, user) => {
  const u = new URL(req.url);
  const q = u.searchParams.get("q");
  const stage = parseStage(u.searchParams.get("stage"));
  const where: Prisma.LeadWhereInput = {
    ...leadScope(user),
    ...(stage ? { stage } : {}),
    ...(q ? { AND: [{ OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { email: { contains: q, mode: "insensitive" } }] }] } : {}),
  };
  const leads = await db.lead.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { assignedTo: { select: { id: true, name: true } } } });
  return json({ leads });
});

export const POST = route("user", async (req, user) => {
  const input = await body(req, leadInput);
  const res = await createLead(user.organization, { ...input, source: input.source || "manual" }, { userId: user.id });
  return json(res, res.duplicate ? 200 : 201);
});
