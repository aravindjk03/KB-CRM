import { route, json } from "@/lib/api";
import { dailyBriefing } from "@/lib/ai-features";

export const POST = route("user", async (_req, user) => json(await dailyBriefing(user.organization, user)));
