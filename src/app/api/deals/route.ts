import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { isManager, leadScope } from "@/lib/auth";
import { createDeal, dealInput, dealScope, DEAL_STAGES } from "@/lib/deals";

export const GET = route("user", async (req, user) => {
  const url = new URL(req.url);
  const stage = url.searchParams.get("stage");
  const leadId = url.searchParams.get("leadId");
  const deals = await db.deal.findMany({
    where: { ...dealScope(user), ...(stage && (DEAL_STAGES as readonly string[]).includes(stage) ? { stage } : {}), ...(leadId ? { leadId } : {}) },
    include: { lead: { select: { id: true, name: true } }, property: { select: { id: true, title: true } }, owner: { select: { id: true, name: true } }, payments: { orderBy: { createdAt: "asc" } }, commissions: true },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });
  return json({ deals });
});

export const POST = route("user", async (req, user) => {
  const input = await body(req, dealInput);
  // agents can only open deals on leads they can see, and only for themselves
  if (!isManager(user)) input.ownerId = null;
  const deal = await createDeal(user.organization, user, input, leadScope(user));
  return json({ deal }, 201);
});
