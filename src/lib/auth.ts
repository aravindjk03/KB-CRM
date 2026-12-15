import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { SESSION_COOKIE, signSession, verifySession } from "./session";

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function checkPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function setSessionCookie(user: { id: string; organizationId: string; role: Role; tokenVersion: number }) {
  const token = await signSession({ uid: user.id, oid: user.organizationId, role: user.role, tv: user.tokenVersion });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = await verifySession(token);
  if (!s) return null;
  const user = await db.user.findUnique({ where: { id: s.uid }, include: { organization: true } });
  if (!user || !user.active || user.organizationId !== s.oid || user.tokenVersion !== s.tv) return null;
  return user;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** For server components: redirects to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export const MANAGER_ROLES: Role[] = ["OWNER", "ADMIN", "MANAGER"];
export const ADMIN_ROLES: Role[] = ["OWNER", "ADMIN"];

export function isManager(u: { role: Role }) {
  return MANAGER_ROLES.includes(u.role);
}
export function isAdmin(u: { role: Role }) {
  return ADMIN_ROLES.includes(u.role);
}

/** Agents and telecallers only see leads assigned to them or unassigned. */
export function leadScope(u: CurrentUser) {
  if (isManager(u)) return { organizationId: u.organizationId };
  return { organizationId: u.organizationId, OR: [{ assignedToId: u.id }, { assignedToId: null }] };
}
