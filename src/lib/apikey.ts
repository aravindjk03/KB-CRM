import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { HttpError } from "./errors";

export async function createApiKey(organizationId: string, name: string) {
  const raw = `pp_live_${randomToken(24)}`;
  const key = await db.apiKey.create({ data: { organizationId, name, prefix: raw.slice(0, 12), hash: sha256(raw) } });
  return { key, raw };
}

/** Authenticates REST API v1 requests via `Authorization: Bearer pp_live_...` or `X-Api-Key`. */
export async function orgFromApiKey(req: Request) {
  const header = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || req.headers.get("x-api-key");
  if (!header) throw new HttpError(401, "Missing API key");
  const key = await db.apiKey.findUnique({ where: { hash: sha256(header.trim()) }, include: { organization: true } });
  if (!key || key.revokedAt) throw new HttpError(401, "Invalid API key");
  db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return key.organization;
}
