import "server-only";
import { db } from "./db";

/**
 * Simple fixed-window limiter backed by the LoginAttempt table (works on serverless —
 * no in-memory state). Returns true when the caller is over the limit.
 */
export async function isLimited(key: string, limit: number, windowMinutes: number) {
  const since = new Date(Date.now() - windowMinutes * 60_000);
  const n = await db.loginAttempt.count({ where: { key, createdAt: { gte: since } } });
  if (n >= limit) return true;
  await db.loginAttempt.create({ data: { key, success: false } });
  return false;
}
