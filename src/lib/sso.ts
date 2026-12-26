/**
 * Single sign-on via OpenID Connect (authorization code + PKCE), verified with the provider's JWKS.
 * Providers: Google Workspace, Microsoft 365 / Entra ID, and any standards-compliant OIDC provider
 * (Okta, Auth0, Zoho, Keycloak, OneLogin, JumpCloud, AWS Cognito...) configured per agency.
 */
import { createHash, randomBytes } from "crypto";
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTPayload } from "jose";
import type { Organization, Role } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { appUrl, getSecrets } from "./settings";
import { assertPublicHttpsUrl } from "./net";
import { hashPassword } from "./auth";
import { checkLimit } from "./billing";
import { audit } from "./audit";
import { hasUsableDomain, workspaceForDomain } from "./sso-domains";

export type ProviderId = "google" | "microsoft" | "oidc";

export type SsoConfig = {
  enforce?: boolean; // password login disabled for everyone except the Owner (break-glass)
  providers?: ProviderId[];
  allowedDomains?: string[]; // e.g. ["abcrealty.com"]; each one only counts once its DNS proof is in (lib/sso-domains.ts)
  autoProvision?: boolean; // create accounts on first SSO login from an allowed domain
  defaultRole?: Exclude<Role, "OWNER">;
  microsoftTenantId?: string; // required for Microsoft: blocks cross-tenant "nOAuth" email spoofing
  oidc?: { issuer?: string; clientId?: string; label?: string };
};

export function getSso(org: Pick<Organization, "sso">): SsoConfig {
  return (org.sso ?? {}) as SsoConfig;
}

const MS_CONSUMER_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad";

type Endpoints = { authorization: string; token: string; jwks: string; issuer: string | ((p: JWTPayload) => boolean); clientId: string; clientSecret: string; scope: string };

const discoveryCache = new Map<string, { at: number; doc: Record<string, string> }>();

// Test-only escape hatch, and even then only for a loopback mock IdP.
const testHttp = () => process.env.OIDC_ALLOW_HTTP === "true";

/** Every URL we fetch on an IdP's say-so must be public https (SSRF): the issuer AND each discovered endpoint. */
async function assertIdpUrl(u: string | undefined, what: string) {
  if (!u) throw new HttpError(502, `The identity provider did not publish a ${what}`);
  // OIDC_ALLOW_HTTP exists solely for the automated test suite's local mock provider (never in production)
  if (testHttp() && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) return;
  await assertPublicHttpsUrl(u, `Identity provider ${what}`);
}

async function discover(issuer: string) {
  const key = issuer.replace(/\/$/, "");
  const hit = discoveryCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.doc;
  const url = `${key}/.well-known/openid-configuration`;
  await assertIdpUrl(url, "issuer");
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
  if (!res.ok) throw new HttpError(502, "Could not load the identity provider's configuration");
  const doc = (await res.json()) as Record<string, string>;
  // The document must describe the issuer we asked for (no borrowing another IdP's config)
  if (String(doc.issuer ?? "").replace(/\/$/, "") !== key) throw new HttpError(502, "The identity provider's configuration is for a different issuer");
  await assertIdpUrl(doc.authorization_endpoint, "authorization endpoint");
  await assertIdpUrl(doc.token_endpoint, "token endpoint");
  await assertIdpUrl(doc.jwks_uri, "key set (jwks_uri)");
  discoveryCache.set(key, { at: Date.now(), doc });
  return doc;
}

export function platformProviders(): ProviderId[] {
  const p: ProviderId[] = [];
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) p.push("google");
  if (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) p.push("microsoft");
  return p;
}

async function endpoints(provider: ProviderId, org: Organization | null): Promise<Endpoints> {
  if (provider === "google") {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) throw new HttpError(503, "Google sign-in is not configured");
    return {
      authorization: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      jwks: "https://www.googleapis.com/oauth2/v3/certs",
      issuer: (p) => p.iss === "https://accounts.google.com" || p.iss === "accounts.google.com",
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      scope: "openid email profile",
    };
  }
  if (provider === "microsoft") {
    if (!process.env.MICROSOFT_CLIENT_ID || !process.env.MICROSOFT_CLIENT_SECRET) throw new HttpError(503, "Microsoft sign-in is not configured");
    const base = "https://login.microsoftonline.com/organizations/oauth2/v2.0";
    return {
      authorization: `${base}/authorize`,
      token: `${base}/token`,
      jwks: "https://login.microsoftonline.com/common/discovery/v2.0/keys",
      issuer: (p) => typeof p.tid === "string" && p.iss === `https://login.microsoftonline.com/${p.tid}/v2.0`,
      clientId: process.env.MICROSOFT_CLIENT_ID,
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
      scope: "openid email profile",
    };
  }
  // custom OIDC (per agency)
  const cfg = org ? getSso(org).oidc : undefined;
  const secret = org ? getSecrets(org).oidcClientSecret : undefined;
  if (!org || !cfg?.issuer || !cfg.clientId || !secret) throw new HttpError(503, "This agency's SSO provider is not configured");
  const doc = await discover(cfg.issuer);
  return { authorization: doc.authorization_endpoint, token: doc.token_endpoint, jwks: doc.jwks_uri, issuer: doc.issuer, clientId: cfg.clientId, clientSecret: secret, scope: "openid email profile" };
}

function secretKey() {
  return new TextEncoder().encode(`${process.env.AUTH_SECRET}:sso`);
}

const b64url = (b: Buffer) => b.toString("base64url");

/** Builds the provider redirect URL and a signed, short-lived state token (stored in an httpOnly cookie). */
export async function startSso(provider: ProviderId, org: Organization | null, next: string) {
  const ep = await endpoints(provider, org);
  const state = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const token = await new SignJWT({ state, nonce, verifier, provider, orgId: org?.id ?? null, next: next.startsWith("/app") ? next : "/app" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(secretKey());
  const url = new URL(ep.authorization);
  url.search = new URLSearchParams({
    client_id: ep.clientId,
    response_type: "code",
    redirect_uri: appUrl(`/api/auth/sso/callback`),
    scope: ep.scope,
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: token };
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export type SsoProfile = { provider: ProviderId; subject: string; issuer: string; email: string; name: string; emailVerified: boolean; domainVerified: boolean; tenantId?: string; orgId: string | null; next: string };

/** Validates state, exchanges the code (PKCE) and verifies the ID token signature, audience, issuer and nonce. */
export async function finishSso(cookie: string | undefined, params: URLSearchParams): Promise<SsoProfile> {
  if (!cookie) throw new HttpError(400, "Sign-in session expired. Please try again.");
  let st: JWTPayload & { state: string; nonce: string; verifier: string; provider: ProviderId; orgId: string | null; next: string };
  try {
    st = (await jwtVerify(cookie, secretKey())).payload as typeof st;
  } catch {
    throw new HttpError(400, "Sign-in session expired. Please try again.");
  }
  if (params.get("error")) throw new HttpError(400, `Sign-in was cancelled (${params.get("error")})`);
  if (!params.get("code") || params.get("state") !== st.state) throw new HttpError(400, "Invalid sign-in response");
  const org = st.orgId ? await db.organization.findUnique({ where: { id: st.orgId } }) : null;
  const ep = await endpoints(st.provider, org);
  const res = await fetch(ep.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: params.get("code")!,
      redirect_uri: appUrl(`/api/auth/sso/callback`),
      client_id: ep.clientId,
      client_secret: ep.clientSecret,
      code_verifier: st.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new HttpError(400, "The identity provider rejected the sign-in");
  const tok = (await res.json()) as { id_token?: string };
  if (!tok.id_token) throw new HttpError(400, "No ID token returned");
  let jwks = jwksCache.get(ep.jwks);
  if (!jwks) jwksCache.set(ep.jwks, (jwks = createRemoteJWKSet(new URL(ep.jwks))));
  const { payload } = await jwtVerify(tok.id_token, jwks, { audience: ep.clientId, ...(typeof ep.issuer === "string" ? { issuer: ep.issuer } : {}) });
  if (typeof ep.issuer === "function" && !ep.issuer(payload)) throw new HttpError(400, "Unexpected token issuer");
  if (payload.nonce !== st.nonce) throw new HttpError(400, "Invalid sign-in (nonce)");

  const email = String(payload.email ?? payload.preferred_username ?? "").toLowerCase();
  if (!email.includes("@")) throw new HttpError(400, "Your identity provider did not share an email address");
  const domain = email.split("@")[1];
  let emailVerified = false;
  let domainVerified = false;
  if (st.provider === "google") {
    emailVerified = payload.email_verified === true;
    domainVerified = emailVerified && typeof payload.hd === "string" && payload.hd.toLowerCase() === domain;
  } else if (st.provider === "microsoft") {
    // Never trust Microsoft's email claim on its own (nOAuth): it is only trusted for the agency's pinned tenant.
    emailVerified = typeof payload.tid === "string" && payload.tid !== MS_CONSUMER_TENANT;
    domainVerified = emailVerified;
  } else {
    emailVerified = payload.email_verified !== false;
    domainVerified = emailVerified;
  }
  // The provider's `sub` is only unique *per issuer*: two agencies' Okta/Keycloak servers can both issue "user-1".
  // The stored identity therefore always includes the issuer (and the tenant for Microsoft).
  const iss = String(payload.iss ?? "");
  return {
    provider: st.provider,
    issuer: iss,
    subject: `${iss}|${payload.tid ? `${payload.tid}:` : ""}${payload.sub}`,
    email,
    name: String(payload.name ?? email.split("@")[0]),
    emailVerified,
    domainVerified,
    tenantId: typeof payload.tid === "string" ? payload.tid : undefined,
    orgId: st.orgId,
    next: st.next,
  };
}

/** Finds or (if allowed) creates the CRM user for a verified SSO identity. */
export async function resolveSsoUser(p: SsoProfile, ip?: string | null) {
  const existing = await db.userIdentity.findUnique({ where: { provider_subject: { provider: p.provider, subject: p.subject } }, include: { user: { include: { organization: true } } } });
  if (existing) {
    // defence in depth: an identity can only sign into the workspace it belongs to
    if (p.orgId && existing.user.organizationId !== p.orgId) throw new HttpError(403, "This account belongs to a different workspace.");
    assertProviderAllowed(existing.user.organization, p);
    return existing.user;
  }
  const domain = p.email.split("@")[1];
  // the agency this login belongs to: chosen at start, or the one that has proven it owns the email domain
  const orgId = p.orgId ?? (await workspaceForDomain(domain));
  const byEmail = await db.user.findUnique({ where: { email: p.email }, include: { organization: true } });
  // A custom OIDC token is only trustworthy for the workspace whose IdP issued it.
  if (p.provider === "oidc" && !p.orgId) throw new HttpError(403, "Start this sign-in from your workspace's sign-in page.");
  const org = byEmail?.organization ?? (orgId ? await db.organization.findUnique({ where: { id: orgId } }) : null);
  if (!org) throw new HttpError(403, "No PropPulse workspace is set up for this account. Ask your admin to invite you.");
  // Pin the workspace: a sign-in started for workspace X (whose IdP verified this token) may never
  // resolve to a user in workspace Y. Otherwise one agency's IdP could assert another agency's emails.
  if (p.orgId && org.id !== p.orgId) throw new HttpError(403, "This account belongs to a different workspace.");
  const cfg = assertProviderAllowed(org, p);
  const domainOk = (cfg.allowedDomains ?? []).map((d) => d.toLowerCase()).includes(domain) && p.domainVerified && (await hasUsableDomain(org.id, [domain]));

  if (byEmail) {
    if (!p.emailVerified || !domainOk) throw new HttpError(403, "For security, link this sign-in from Settings, under My profile, first, or ask your admin to add and verify your email domain for SSO.");
    await db.userIdentity.create({ data: { userId: byEmail.id, provider: p.provider, subject: p.subject, email: p.email } });
    await audit(org.id, { type: "user", id: byEmail.id, label: byEmail.email }, "auth.sso_linked", { type: "user", id: byEmail.id }, { provider: p.provider }, ip);
    return byEmail;
  }
  if (!cfg.autoProvision || !domainOk) throw new HttpError(403, "You don't have an account in this workspace yet. Ask your admin to invite you.");
  await checkLimit(org, "users");
  const user = await db.user.create({
    data: {
      organizationId: org.id,
      email: p.email,
      name: p.name,
      role: cfg.defaultRole ?? "AGENT",
      passwordHash: await hashPassword(randomBytes(32).toString("hex")), // unusable: SSO only
      identities: { create: { provider: p.provider, subject: p.subject, email: p.email } },
    },
    include: { organization: true },
  });
  await audit(org.id, { type: "system", label: `SSO (${p.provider})` }, "auth.sso_provisioned", { type: "user", id: user.id }, { email: p.email, role: user.role }, ip);
  return user;
}

function assertProviderAllowed(org: Organization, p: SsoProfile) {
  const cfg = getSso(org);
  if (!(cfg.providers ?? []).includes(p.provider)) throw new HttpError(403, "This sign-in method isn't enabled for your workspace.");
  if (p.provider === "microsoft" && (!cfg.microsoftTenantId || cfg.microsoftTenantId.toLowerCase() !== p.tenantId?.toLowerCase())) {
    throw new HttpError(403, "This Microsoft account isn't from your company's directory.");
  }
  return cfg;
}

/**
 * Password login is blocked when the agency enforces SSO (the Owner keeps password access as break-glass).
 * If none of its domains is proven any more (a grace period ran out), staff may not be able to use SSO at all,
 * so enforcement pauses rather than locking them out.
 */
export async function passwordLoginAllowed(user: { role: Role; organization: Pick<Organization, "id" | "sso"> }) {
  const cfg = getSso(user.organization);
  if (!cfg.enforce || user.role === "OWNER") return true;
  // Workspaces that enforced SSO without listing any domain (possible before domains had to be proven) stay enforced.
  if (!cfg.allowedDomains?.length) return false;
  return !(await hasUsableDomain(user.organization.id, cfg.allowedDomains));
}
