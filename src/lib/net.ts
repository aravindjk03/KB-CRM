import { lookup } from "dns/promises";
import { request as httpsRequest } from "https";
import { isIP, type LookupFunction } from "net";
import { HttpError } from "./errors";

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

/** Expands any textual IPv6 address (incl. "::" and embedded dotted IPv4) into 8 16-bit groups. */
export function expandV6(ip: string): number[] | null {
  let x = ip.toLowerCase().split("%")[0];
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(x);
  if (v4) {
    const n = v4.slice(1).map(Number);
    if (n.some((o) => o > 255)) return null;
    x = x.slice(0, v4.index) + `${((n[0] << 8) | n[1]).toString(16)}:${((n[2] << 8) | n[3]).toString(16)}`;
  }
  const halves = x.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return null;
  const groups = [...head, ...Array(fill).fill("0"), ...tail].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

const v4From = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

function privateV6(ip: string) {
  const g = expandV6(ip);
  if (!g) return true; // unparseable: refuse
  const zeroTo = (n: number) => g.slice(0, n).every((v) => v === 0);
  if (zeroTo(8)) return true; // ::
  if (zeroTo(7) && g[7] === 1) return true; // ::1
  if (zeroTo(5) && g[5] === 0xffff) return privateV4(v4From(g[6], g[7])); // ::ffff:a.b.c.d (any spelling)
  if (zeroTo(6)) return privateV4(v4From(g[6], g[7])); // ::a.b.c.d (IPv4-compatible)
  if (g[0] === 0x64 && g[1] === 0xff9b) return g[2] === 1 || privateV4(v4From(g[6], g[7])); // NAT64
  if (g[0] === 0x2002) return privateV4(v4From(g[1], g[2])); // 6to4
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentation
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link/site local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

export function isPrivateIp(ip: string) {
  return isIP(ip) === 6 ? privateV6(ip) : isIP(ip) === 4 ? privateV4(ip) : true;
}

/** SSRF guard: the URL must be https and resolve only to public IP addresses. Returns the vetted addresses. */
export async function assertPublicHttpsUrl(raw: string, what = "URL") {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, `Invalid ${what}`);
  }
  if (u.protocol !== "https:") throw new HttpError(400, `${what} must use https`);
  if (u.username || u.password) throw new HttpError(400, "Credentials in URLs are not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.home\.arpa)$/i.test(host)) throw new HttpError(400, "Internal hosts are not allowed");
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new HttpError(400, "Host does not resolve");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new HttpError(400, "Private or internal network addresses are not allowed");
  return Object.assign(u, { vetted: addrs as { address: string; family: number }[] });
}

/**
 * POSTs to a vetted https URL, connecting only to the address that was just checked (closes the
 * DNS-rebinding gap between the check and the connection). No redirects are followed.
 */
export async function pinnedPost(raw: string, headers: Record<string, string>, body: string, timeoutMs = 10_000): Promise<{ status: number }> {
  const u = await assertPublicHttpsUrl(raw);
  const pick = u.vetted[0];
  const pinned: LookupFunction = (_host, opts, cb) => {
    if ((opts as { all?: boolean }).all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [pick]);
    else cb(null, pick.address, pick.family);
  };
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      { method: "POST", hostname: u.hostname.replace(/^\[|\]$/g, ""), port: u.port || 443, path: `${u.pathname}${u.search}`, headers: { ...headers, "Content-Length": Buffer.byteLength(body).toString() }, lookup: pinned, timeout: timeoutMs },
      (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0 }));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`timed out after ${timeoutMs}ms`)));
    req.on("error", reject);
    req.end(body);
  });
}
