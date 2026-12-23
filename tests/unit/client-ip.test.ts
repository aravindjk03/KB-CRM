import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/lib/db", () => ({ db: {} }));
import { clientIp } from "../../src/lib/ratelimit";

const req = (h: Record<string, string>) => new Request("http://x", { headers: h });
afterEach(() => vi.unstubAllEnvs());

describe("clientIp", () => {
  it("ignores cf-connecting-ip unless the host is configured to set it", () => {
    expect(clientIp(req({ "cf-connecting-ip": "6.6.6.6", "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("2.2.2.2");
  });
  it("uses cf-connecting-ip when configured, and falls back when it is missing", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "cf-connecting-ip");
    expect(clientIp(req({ "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" }))).toBe("9.9.9.9");
    expect(clientIp(req({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("2.2.2.2");
  });
});
