import { route, body, json } from "@/lib/api";
import { db } from "@/lib/db";
import { sequenceInput } from "./schema";

export const POST = route("manager", async (req, user) => {
  const input = await body(req, sequenceInput);
  const seq = await db.sequence.create({ data: { ...input, organizationId: user.organizationId } });
  return json({ sequence: seq }, 201);
});
