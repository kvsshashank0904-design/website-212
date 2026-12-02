// Shared formatting & date helpers (safe for server and client).
// The business runs in India, so "today" and day boundaries use Asia/Kolkata.

export const TZ = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

type Num = number | string | { toString(): string } | null | undefined;

export function toNum(v: Num): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : 0;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rupees(v: Num, precise = false) {
  const n = toNum(v);
  if (!precise && Number.isInteger(n)) return inr.format(n);
  return precise ? inr2.format(n) : inr.format(Math.round(n));
}

export function qty(v: Num) {
  const n = toNum(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

/** YYYY-MM-DD for "today" in India */
export function todayISO(now = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** A DATE column value (UTC midnight) from YYYY-MM-DD */
export function dateOnly(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** YYYY-MM-DD from a DATE column value */
export function isoDate(d: Date | null | undefined) {
  return d ? d.toISOString().slice(0, 10) : "";
}

/** [start, end) instants for an IST calendar day — for timestamp columns */
export function istDayRange(iso: string): [Date, Date] {
  const start = new Date(dateOnly(iso).getTime() - IST_OFFSET_MS);
  return [start, new Date(start.getTime() + 24 * 60 * 60 * 1000)];
}

/** [start, end) instants for an IST date range, inclusive of both ISO days */
export function istRange(fromIso: string, toIso: string): [Date, Date] {
  return [istDayRange(fromIso)[0], istDayRange(toIso)[1]];
}

export function addDays(iso: string, days: number) {
  const d = dateOnly(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
}

export function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`;
}
export function monthEnd(iso: string) {
  const d = dateOnly(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return isoDate(d);
}
export function daysInMonth(iso: string) {
  return Number(monthEnd(iso).slice(8, 10));
}

/** IST calendar date (YYYY-MM-DD) of an instant */
export function istDateOf(d: Date) {
  return todayISO(d);
}

export function fmtDate(d: Date | string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!d) return "—";
  const date = typeof d === "string" ? dateOnly(d) : d;
  return new Intl.DateTimeFormat("en-IN", { timeZone: typeof d === "string" ? "UTC" : TZ, ...opts }).format(date);
}

/** For DATE columns (stored at UTC midnight) */
export function fmtDay(d: Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...opts }).format(d);
}

export function fmtDateTime(d: Date | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);
}

export function fmtTime(d: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(d);
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export function titleCase(s: string) {
  return s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function telHref(phone: string) {
  return `tel:+91${phone.replace(/\D/g, "").slice(-10)}`;
}
export function waHref(phone: string, text?: string) {
  const n = `91${phone.replace(/\D/g, "").slice(-10)}`;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function hoursBetween(checkIn?: string | null, checkOut?: string | null) {
  if (!checkIn || !checkOut) return null;
  const [h1, m1] = checkIn.split(":").map(Number);
  const [h2, m2] = checkOut.split(":").map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins < 0) mins += 24 * 60; // overnight shift
  return Math.round((mins / 60) * 100) / 100;
}

/** Instant N days ago (server-side helpers keep components pure) */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 86400_000);
}
/** Day of week (0 = Sunday) in India right now */
export function istWeekday() {
  return new Date(Date.now() + IST_OFFSET_MS).getUTCDay();
}
