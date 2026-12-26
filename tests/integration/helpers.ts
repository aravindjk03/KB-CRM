import { db } from "@/lib/db";

export const BASE = process.env.TEST_BASE_URL || "http://localhost:3100";

// Random per run, so rate-limit counters left by a previous run never collide with this one.
const RUN = Math.floor(Math.random() * 1_000_000);
let ipCounter = 0;
/** Each logical client gets its own fake IP so per-IP rate limits don't interfere between tests. */
export const freshIp = () => {
  const n = RUN * 1000 + ++ipCounter;
  return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
};

const phones = new Map<string, string>();
let phoneCounter = 0;
/** Maps a readable test number to a unique real-looking number for this run (same input → same output). */
export function P(label: string): string {
  if (!phones.has(label)) phones.set(label, `9${String(RUN).padStart(6, "0")}${String(++phoneCounter).padStart(3, "0")}`);
  return phones.get(label)!;
}

export class Client {
  cookie = "";
  ip = freshIp();
  constructor(public origin = BASE) {}

  async req(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string>; redirect?: RequestRedirect } = {}) {
    const headers: Record<string, string> = { "X-Forwarded-For": this.ip, Origin: this.origin, ...(opts.headers ?? {}) };
    if (this.cookie && !opts.headers?.Cookie) headers.Cookie = this.cookie;
    if (opts.body !== undefined && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    const res = await fetch(BASE + path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body),
      redirect: opts.redirect ?? "manual",
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const [pair] = c.split(";");
      if (pair.startsWith("pp_session=")) this.cookie = pair.endsWith("=") ? "" : pair;
    }
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json: json as Record<string, any>, text, headers: res.headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
  }
}

let n = 0;
export async function newAgency(demo = false) {
  const c = new Client();
  const id = `${Date.now()}${++n}`;
  const email = `owner${id}@test.dev`;
  const r = await c.req("/api/auth/signup", {
    body: { agencyName: `Agency ${id}`, name: "Owner Person", email, password: "password123", currency: "INR", timezone: "Asia/Kolkata", demoData: demo, acceptTerms: true },
  });
  if (r.status !== 200) throw new Error(`signup failed: ${r.status} ${r.text}`);
  return { c, email, slug: r.json.slug as string };
}

export async function addMember(owner: Client, role: "AGENT" | "MANAGER" | "ADMIN" | "TELECALLER", areas: string[] = []) {
  const email = `${role.toLowerCase()}${Date.now()}${++n}@test.dev`;
  const r = await owner.req("/api/team", { body: { name: `${role} Person`, email, role, password: "password123", areas } });
  if (r.status !== 201) throw new Error(`add member failed: ${r.status} ${r.text}`);
  const c = new Client();
  const l = await c.req("/api/auth/login", { body: { email, password: "password123" } });
  if (l.status !== 200) throw new Error("member login failed");
  return { c, email, id: r.json.user.id as string };
}

/** Stands in for publishing the DNS record: marks a saved SSO domain as proven. */
export async function proveDomain(domain: string) {
  await db.ssoDomain.updateMany({ where: { domain }, data: { verifiedDomain: domain, verifiedAt: new Date() } });
}
