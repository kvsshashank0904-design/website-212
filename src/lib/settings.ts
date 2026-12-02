import "server-only";
import { cache } from "react";
import { db } from "./db";

export type DayHours = { day: number; open: string; close: string; closed: boolean };
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const getSettings = cache(async () => {
  const s = await db.businessSettings.findUnique({ where: { id: 1 } });
  if (s) return s;
  // First run before seeding: minimal row so pages render.
  return db.businessSettings.create({ data: { id: 1, brandName: "BK's Kitchen" } });
});

export type Settings = Awaited<ReturnType<typeof getSettings>>;

export function parseHours(v: unknown): DayHours[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((d): d is DayHours => typeof d === "object" && d !== null && "day" in d)
    .sort((a, b) => a.day - b.day);
}

/** Is the restaurant open right now (Asia/Kolkata)? */
export function openStatus(hours: DayHours[], now = new Date()) {
  if (hours.length === 0) return null;
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  const day = ist.getUTCDay();
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const today = hours.find((h) => h.day === day);
  if (!today || today.closed) return { open: false, label: "Closed today" };
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const o = toMin(today.open);
  const c = toMin(today.close);
  if (mins >= o && mins < c) return { open: true, label: `Open now · until ${fmt12(today.close)}` };
  if (mins < o) return { open: false, label: `Opens at ${fmt12(today.open)}` };
  return { open: false, label: "Closed for today" };
}

export function fmt12(t: string) {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === "00" ? `${h12} ${suffix}` : `${h12}:${m} ${suffix}`;
}
