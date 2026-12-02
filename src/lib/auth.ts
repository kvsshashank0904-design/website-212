import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "./db";

const COOKIE = "bks_session";
const CUSTOMER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const STAFF_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours for admin/staff

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  role: Role;
};

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

let dummy: Promise<string> | null = null;
/** A real bcrypt hash used when the email doesn't exist, so timing doesn't reveal accounts. */
export function dummyHash() {
  dummy ??= bcrypt.hash(randomBytes(16).toString("hex"), 12);
  return dummy;
}

export async function createSession(userId: string, role: Role) {
  const token = randomBytes(32).toString("base64url");
  const ttl = role === "CUSTOMER" ? CUSTOMER_TTL_MS : STAFF_TTL_MS;
  const expiresAt = new Date(Date.now() + ttl);
  const ua = (await headers()).get("user-agent")?.slice(0, 250) ?? null;
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt, userAgent: ua } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(COOKIE);
}

/** Current user for this request (deduplicated per request). Never trusts the client. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, name: true, email: true, phone: true, address: true, role: true, isActive: true } } },
  });
  if (!session) return null;
  if (session.expiresAt < new Date() || !session.user.isActive) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  const { isActive: _ignored, ...user } = session.user;
  return user;
});

// ───────── Permissions ─────────

export type Permission =
  | "orders"
  | "bookings"
  | "menu.availability"
  | "attendance"
  | "mess.counts"
  | "admin.full";

const STAFF_PERMS: Permission[] = ["orders", "bookings", "menu.availability", "attendance", "mess.counts"];

export function can(user: Pick<SessionUser, "role"> | null, perm: Permission) {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role === "STAFF") return STAFF_PERMS.includes(perm);
  return false;
}

/** For customer pages: requires any signed-in user. */
export async function requireUser(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** For the admin area: staff or admin. */
export async function requireStaff() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (user.role === "CUSTOMER") redirect("/admin/login?denied=1");
  return user;
}

/** Owner-only operations (finance, staff records, settings...). Use in every server action/page. */
export async function requireAdmin() {
  const user = await requireStaff();
  if (user.role !== "ADMIN") redirect("/admin?denied=1");
  return user;
}

export async function requirePermission(perm: Permission) {
  const user = await requireStaff();
  if (!can(user, perm)) redirect("/admin?denied=1");
  return user;
}

// ───────── Brute-force protection ─────────

const WINDOW_MS = 15 * 60 * 1000;

export async function isRateLimited(email: string, ip: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([
    db.loginAttempt.count({ where: { key: `email:${email}`, success: false, createdAt: { gte: since } } }),
    db.loginAttempt.count({ where: { key: `ip:${ip}`, success: false, createdAt: { gte: since } } }),
  ]);
  return byEmail >= 5 || byIp >= 25;
}

export async function recordLoginAttempt(email: string, ip: string, success: boolean) {
  await db.loginAttempt.createMany({
    data: [
      { key: `email:${email}`, success },
      { key: `ip:${ip}`, success },
    ],
  });
  if (success) {
    await db.loginAttempt.deleteMany({ where: { key: `email:${email}`, success: false } });
  }
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}
