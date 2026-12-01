import { z } from "zod";
import { route, body, json, HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/auth";
import { aiText } from "@/lib/ai";

type Ctx = { params: Promise<{ id: string }> };

/** AI-drafted next message, using the lead's timeline for context. */
export const POST = route("user", async (req, user, ctx: Ctx) => {
  const { channel, goal } = await body(req, z.object({ channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]), goal: z.string().max(300).optional() }));
  const lead = await db.lead.findFirst({ where: { id: (await ctx.params).id, ...leadScope(user) }, include: { activities: { orderBy: { createdAt: "desc" }, take: 15 } } });
  if (!lead) throw new HttpError(404, "Lead not found");
  const text = await aiText(user.organization, {
    system: `You write ${channel === "EMAIL" ? "short emails" : channel === "SMS" ? "SMS under 300 characters" : "WhatsApp messages under 80 words"} for ${user.name}, a consultant at ${user.organization.name} (real estate). Warm, specific, one clear call to action. Plain text, no placeholders.`,
    prompt: `Lead: ${JSON.stringify({ name: lead.name, stage: lead.stage, intent: lead.intent, budgetMax: lead.budgetMax, locations: lead.locations, bedrooms: lead.bedrooms, timeline: lead.timeline })}\nRecent timeline:\n${lead.activities.map((a) => `- ${a.title}${a.body ? `: ${a.body.slice(0, 200)}` : ""}`).join("\n")}\nGoal: ${goal || "move the lead to the next step"}`,
    effort: "low",
    maxTokens: 1500,
  });
  return json({ text });
});
