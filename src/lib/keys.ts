import { db } from "./db";
import { ciphertextVersion, currentKeyVersion, decrypt, encrypt } from "./crypto";
import { audit } from "./audit";

/**
 * Re-encrypts tenant secrets that are still on an older key. Safe to run any time and repeatedly:
 * each row is read with its own key version and written with the current one.
 */
export async function reencryptSecrets(onlyOrgId?: string, actor: { id?: string; label?: string } = {}) {
  const target = currentKeyVersion();
  const orgs = await db.organization.findMany({
    where: { ...(onlyOrgId ? { id: onlyOrgId } : {}), secrets: { not: null } },
    select: { id: true, secrets: true },
  });
  let updated = 0;
  for (const o of orgs) {
    if (!o.secrets || ciphertextVersion(o.secrets) === target) continue;
    const fresh = encrypt(decrypt(o.secrets));
    // optimistic: only replace if nobody changed it meanwhile
    const r = await db.organization.updateMany({ where: { id: o.id, secrets: o.secrets }, data: { secrets: fresh, secretsKeyVersion: target } });
    if (r.count) {
      updated++;
      await audit(o.id, { type: actor.id ? "user" : "system", id: actor.id, label: actor.label }, "keys.reencrypt", { type: "organization", id: o.id }, { toVersion: target });
    }
  }
  return { updated, keyVersion: target };
}

export async function keyStatus(orgId: string) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { secrets: true } });
  return { current: currentKeyVersion(), stored: org.secrets ? ciphertextVersion(org.secrets) : null };
}
