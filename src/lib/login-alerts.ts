/** "New sign-in" alerts: email the user when their account is used from a device we haven't seen. */
import fs from "fs";
import { cookies } from "next/headers";
import maxmind, { type CityResponse, type Reader } from "maxmind";
import type { Organization, User } from "@prisma/client";
import { db } from "./db";
import { randomToken } from "./crypto";
import { enqueue } from "./queue";
import { clientIp } from "./ratelimit";
import { audit } from "./audit";
import { sendEmail } from "./providers/email";
import { appUrl } from "./settings";

export const DEVICE_COOKIE = "pp_dev";

let geo: Reader<CityResponse> | null | undefined;
async function geoReader() {
  if (geo !== undefined) return geo;
  const p = process.env.GEOIP_DB_PATH; // MaxMind GeoLite2-City.mmdb (free account at maxmind.com)
  geo = p && fs.existsSync(p) ? await maxmind.open<CityResponse>(p) : null;
  return geo;
}

export async function locate(ip: string | null) {
  if (!ip || ip === "unknown") return {};
  try {
    const r = (await geoReader())?.get(ip);
    return { city: r?.city?.names?.en, country: r?.country?.names?.en };
  } catch {
    return {};
  }
}

/** Call right after a successful login (password or SSO). Never blocks or fails the login. */
export async function recordLogin(user: Pick<User, "id" | "organizationId" | "email">, req: Request, method: string) {
  try {
    const jar = await cookies();
    let deviceId = jar.get(DEVICE_COOKIE)?.value;
    if (!deviceId || !/^[\w-]{20,64}$/.test(deviceId)) {
      deviceId = randomToken(24);
      jar.set(DEVICE_COOKIE, deviceId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 730 });
    }
    const ip = clientIp(req);
    const [{ city, country }, seen, any] = await Promise.all([
      locate(ip),
      db.loginEvent.findFirst({ where: { userId: user.id, deviceId }, select: { id: true } }),
      db.loginEvent.findFirst({ where: { userId: user.id }, select: { id: true } }),
    ]);
    const newDevice = Boolean(any) && !seen; // first ever login isn't "new"
    const ev = await db.loginEvent.create({
      data: { userId: user.id, method, ip, userAgent: req.headers.get("user-agent")?.slice(0, 300), deviceId, city, country, newDevice },
    });
    await audit(user.organizationId, { type: "user", id: user.id, label: user.email }, "auth.login", { type: "user", id: user.id }, { method, newDevice, city, country }, ip);
    if (newDevice) await enqueue(user.organizationId, "login_alert", { eventId: ev.id }, { dedupeKey: `login_alert:${ev.id}` });
  } catch (e) {
    console.error("[login-alert] could not record login", e);
  }
}

function describeAgent(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${br} on ${os}`;
}

/** Job handler: sends the alert email. */
export async function sendLoginAlert(eventId: string) {
  const ev = await db.loginEvent.findUnique({ where: { id: eventId }, include: { user: { include: { organization: true } } } });
  if (!ev) return;
  const org: Organization = ev.user.organization;
  const where = [ev.city, ev.country].filter(Boolean).join(", ") || "location unavailable";
  const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: org.timezone }).format(ev.createdAt);
  await sendEmail(
    org,
    ev.user.email,
    "New sign-in to your PropPulse account",
    `Hi ${ev.user.name.split(" ")[0]},\n\nYour PropPulse account (${org.name}) was just signed in from a new device.\n\nWhen: ${when}\nDevice: ${describeAgent(ev.userAgent)}\nIP address: ${ev.ip ?? "unknown"}\nLocation: ${where}\nMethod: ${ev.method}\n\nIf this was you, you can ignore this email.\n\nIf it wasn't you, change your password right away — this signs out every other device: ${appUrl("/app/settings")}\nThen tell your workspace admin.\n\n— PropPulse security`,
  );
}
