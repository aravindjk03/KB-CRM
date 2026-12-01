import { lookup } from "dns/promises";
import { isIP } from "net";
import { HttpError } from "./errors";

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

function privateV6(ip: string) {
  const x = ip.toLowerCase();
  if (x === "::1" || x === "::") return true;
  if (x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb")) return true;
  const mapped = x.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? privateV4(mapped[1]) : false;
}

export function isPrivateIp(ip: string) {
  return isIP(ip) === 6 ? privateV6(ip) : privateV4(ip);
}

/** SSRF guard: the URL must be https and resolve only to public IP addresses. */
export async function assertPublicHttpsUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, "Invalid URL");
  }
  if (u.protocol !== "https:") throw new HttpError(400, "Webhook URL must use https");
  if (u.username || u.password) throw new HttpError(400, "Credentials in URLs are not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new HttpError(400, "Internal hosts are not allowed");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new HttpError(400, "Host does not resolve");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new HttpError(400, "Private or internal network addresses are not allowed");
  return u;
}
