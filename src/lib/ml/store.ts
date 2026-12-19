import type { Prisma } from "@prisma/client";
import { db } from "../db";

/** Per-agency model storage with a short in-process cache (models are tiny JSON). */
const cache = new Map<string, { at: number; data: unknown }>();
const TTL = 5 * 60_000;

export async function loadModel<T>(organizationId: string, kind: string): Promise<T | null> {
  const key = `${organizationId}:${kind}`;
  const hit = cache.get(key);
  // "no model yet" is cached briefly so a model trained by another process (the worker) is picked up quickly
  if (hit && Date.now() - hit.at < (hit.data ? TTL : 30_000)) return hit.data as T;
  const row = await db.mlModel.findUnique({ where: { organizationId_kind: { organizationId, kind } } });
  cache.set(key, { at: Date.now(), data: row?.data ?? null });
  return (row?.data as T) ?? null;
}

export async function saveModel(organizationId: string, kind: string, data: unknown, metrics?: unknown) {
  await db.mlModel.upsert({
    where: { organizationId_kind: { organizationId, kind } },
    create: { organizationId, kind, data: data as Prisma.InputJsonValue, metrics: (metrics ?? undefined) as Prisma.InputJsonValue },
    update: { data: data as Prisma.InputJsonValue, metrics: (metrics ?? undefined) as Prisma.InputJsonValue, trainedAt: new Date() },
  });
  cache.set(`${organizationId}:${kind}`, { at: Date.now(), data });
}
