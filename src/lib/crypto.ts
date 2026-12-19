import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "crypto";

/**
 * Key ring for envelope-free AES-256-GCM.
 *
 *   ENCRYPTION_KEYS="v3:<secret>,v2:<old secret>"   (first entry = current key)
 *   ENCRYPTION_KEY="<secret>"                         (legacy single key = version 1)
 *
 * Ciphertexts are stored as "v<N>.<base64>" (legacy values without a prefix are version 1),
 * so old data stays readable while new data uses the newest key: rotation needs no downtime.
 */
type Key = { version: number; key: Buffer };

function derive(secret: string) {
  return createHash("sha256").update(secret).digest();
}

export function keyRing(): Key[] {
  const ring: Key[] = [];
  for (const part of (process.env.ENCRYPTION_KEYS || "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = /^v(\d+):(.+)$/.exec(part);
    if (!m) throw new Error("ENCRYPTION_KEYS entries must look like v2:<secret>");
    ring.push({ version: Number(m[1]), key: derive(m[2]) });
  }
  if (process.env.ENCRYPTION_KEY && !ring.some((k) => k.version === 1)) ring.push({ version: 1, key: derive(process.env.ENCRYPTION_KEY) });
  if (!ring.length) throw new Error("ENCRYPTION_KEY or ENCRYPTION_KEYS is not set");
  return ring;
}

export function currentKeyVersion() {
  return keyRing()[0].version;
}

/** AES-256-GCM with the current key. Output: "v<N>." + base64(iv | tag | ciphertext). */
export function encrypt(plain: string): string {
  const { version, key } = keyRing()[0];
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v${version}.${Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64")}`;
}

export function ciphertextVersion(payload: string): number {
  const m = /^v(\d+)\./.exec(payload);
  return m ? Number(m[1]) : 1;
}

export function decrypt(payload: string): string {
  const version = ciphertextVersion(payload);
  const body = payload.replace(/^v\d+\./, "");
  const entry = keyRing().find((k) => k.version === version);
  if (!entry) throw new Error(`No key for ciphertext version v${version}`);
  const buf = Buffer.from(body, "base64");
  if (buf.length < 29) throw new Error("Ciphertext too short");
  const decipher = createDecipheriv("aes-256-gcm", entry.key, buf.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hmac(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
