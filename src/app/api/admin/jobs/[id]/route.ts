import { route, json, HttpError } from "@/lib/api";
import { retryJob } from "@/lib/queue";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route("admin", async (_req, user, ctx: Ctx) => {
  const id = (await ctx.params).id;
  if (!(await retryJob(user.organizationId, id))) throw new HttpError(404, "No failed job with that id");
  await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "job.retry", { type: "job", id });
  return json({ ok: true });
});
