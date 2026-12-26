import { db } from "./db";
import { hmac } from "./crypto";
import { enqueue } from "./queue";
import { pinnedPost } from "./net";

export type WebhookEvent =
  | "lead.created"
  | "lead.updated"
  | "lead.stage_changed"
  | "call.completed"
  | "visit.scheduled"
  | "visit.completed"
  | "message.received";

/** Fan out an event to the tenant's webhook endpoints (delivered by the job worker with retries). */
export async function emitEvent(organizationId: string, event: WebhookEvent, data: unknown) {
  const endpoints = await db.webhookEndpoint.findMany({ where: { organizationId, active: true } });
  for (const ep of endpoints) {
    if (!ep.events.includes("*") && !ep.events.includes(event)) continue;
    await enqueue(organizationId, "webhook_delivery", { endpointId: ep.id, event, data: JSON.parse(JSON.stringify(data ?? null)), at: new Date().toISOString() }, { maxAttempts: 5 });
  }
}

export async function deliverWebhook(payload: { endpointId: string; event: string; data: unknown; at: string }, orgId?: string) {
  const ep = await db.webhookEndpoint.findFirst({ where: { id: payload.endpointId, ...(orgId ? { organizationId: orgId } : {}) } });
  if (!ep || !ep.active) return;
  // Re-checked at delivery time and pinned to the vetted IP (DNS rebinding can't redirect it inward).
  const body = JSON.stringify({ event: payload.event, data: payload.data, sentAt: payload.at });
  const res = await pinnedPost(
    ep.url,
    { "Content-Type": "application/json", "X-PropPulse-Event": payload.event, "X-PropPulse-Signature": `sha256=${hmac(ep.secret, body)}` },
    body,
  );
  if (res.status < 200 || res.status >= 300) throw new Error(`Webhook ${new URL(ep.url).host} responded ${res.status}`);
}
