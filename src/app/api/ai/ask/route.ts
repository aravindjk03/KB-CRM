import { z } from "zod";
import { route, body, json } from "@/lib/api";
import { askData } from "@/lib/ai-features";

export const POST = route("manager", async (req, user) => {
  const { question } = await body(req, z.object({ question: z.string().trim().min(3).max(500) }));
  return json(await askData(user.organization, question));
});
