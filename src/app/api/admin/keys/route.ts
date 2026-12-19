import { route, json } from "@/lib/api";
import { keyStatus, reencryptSecrets } from "@/lib/keys";

export const GET = route("admin", async (_req, user) => json(await keyStatus(user.organizationId)));

/** Re-encrypts this workspace's stored credentials with the newest key. Zero downtime; safe to repeat. */
export const POST = route("admin", async (_req, user) => json(await reencryptSecrets(user.organizationId, { id: user.id, label: user.email })));
