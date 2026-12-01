import { db } from "./db";
import { hmac } from "./crypto";
import { enqueue } from "./jobs";
import { assertPublicHttpsUrl } from "./net";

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

export async function deliverWebhook(payload: { endpointId: string; event: string; data: unknown; at: string }) {
  const ep = await db.webhookEndpoint.findUnique({ where: { id: payload.endpointId } });
  if (!ep || !ep.active) return;
  // Re-check at delivery time: DNS may have been changed to point at an internal address (DNS rebinding).
  await assertPublicHttpsUrl(ep.url);
  const body = JSON.stringify({ event: payload.event, data: payload.data, sentAt: payload.at });
  const res = await fetch(ep.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-PropPulse-Event": payload.event,
      "X-PropPulse-Signature": `sha256=${hmac(ep.secret, body)}`,
    },
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Webhook ${ep.url} responded ${res.status}`);
}
