"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, requireAdmin, verifyPassword, createSession } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";

const url = () => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.url("Enter a full link starting with https://").max(400).optional()).transform((v) => v ?? null);

const SECTIONS = {
  business: z.object({
    brandName: f.str(80, "Name"),
    legalName: f.optStr(160),
    tagline: f.optStr(120),
    foundedYear: f.optInt(1900, 2100),
    fssaiNumber: f.optStr(30),
    gstin: f.optStr(20),
  }),
  contact: z.object({
    phonePrimary: f.optPhone(),
    phoneSecondary: f.optPhone(),
    phoneTertiary: f.optPhone(),
    whatsapp: f.optPhone(),
    email: f.optEmail(),
    addressLine: f.optStr(200),
    city: f.optStr(60),
    pincode: f.optStr(10),
    mapsUrl: url(),
    mapsEmbedQuery: f.optStr(200),
    instagramUrl: url(),
    facebookUrl: url(),
    youtubeUrl: url(),
  }),
  content: z.object({
    heroHeadline: f.optStr(120),
    heroSubtext: f.optStr(300),
    promiseLine: f.optStr(120),
    aboutTitle: f.optStr(120),
    aboutText: f.optStr(1200),
    mission: f.optStr(500),
    messIntro: f.optStr(500),
    messTimings: f.optStr(200),
    messRules: f.optStr(800),
    pgIntro: f.optStr(500),
    pgAmenities: z.preprocess((v) => (typeof v === "string" ? v.split("\n") : []), z.array(z.string()).transform((a) => a.map((s) => s.trim()).filter(Boolean).slice(0, 20))),
  }),
  service: z.object({
    orderingEnabled: f.bool(),
    bookingEnabled: f.bool(),
    deliveryNote: f.optStr(200),
    hoursNote: f.optStr(160),
  }),
  google: z.object({
    googlePlaceId: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().regex(/^[A-Za-z0-9_-]{10,200}$/, "That doesn't look like a Place ID").optional()).transform((v) => v ?? null),
    googleReviewUrl: url(),
  }),
  payroll: z.object({
    payrollMonthlyBasis: z.enum(["CALENDAR_DAYS", "FIXED_30", "FIXED_26"]),
    payrollHalfDayFactor: z.coerce.number().min(0).max(1),
    payrollPaidLeave: f.bool(),
    payrollHolidayPaid: f.bool(),
    payrollProrateAbsences: f.bool(),
    overtimeEnabled: f.bool(),
    overtimeRateMultiplier: z.coerce.number().min(1).max(3),
    shiftStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM"),
    lateGraceMinutes: z.coerce.number().int().min(0).max(240),
    standardShiftHours: z.coerce.number().min(1).max(16),
  }),
  operations: z.object({
    taxPercent: z.coerce.number().min(0).max(28),
    taxInclusive: f.bool(),
    stockDeductStage: z.enum(["CONFIRMED", "PREPARING", "COMPLETED"]),
    consumptionWindowDays: z.coerce.number().int().min(3).max(90),
    stockAlertDays: z.coerce.number().int().min(0).max(60),
    reorderCoverDays: z.coerce.number().int().min(1).max(90),
    expiryAlertDays: z.coerce.number().int().min(0).max(60),
    orderPendingAlertMinutes: z.coerce.number().int().min(1).max(600),
  }),
  terms: z.object({
    messExpiryAlertDays: z.coerce.number().int().min(0).max(30),
    pgRentDueDay: z.coerce.number().int().min(1).max(28),
    messTerms: f.optStr(4000),
    pgTerms: f.optStr(4000),
  }),
} as const;

export async function saveSettingsAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const section = String(form.get("section") ?? "") as keyof typeof SECTIONS;
  const schema = SECTIONS[section];
  if (!schema) return fail("Unknown section.");
  const parsed = parseForm(schema as z.ZodType, form);
  if (parsed.error) return parsed.error;
  const data = parsed.data as Record<string, unknown>;
  const before = await db.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
  const ch = diff(before as unknown as Record<string, unknown>, data);
  await db.$transaction(async (tx) => {
    await tx.businessSettings.update({ where: { id: 1 }, data });
    if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "Settings", entityId: section, summary: `updated ${section} settings`, before: ch.before, after: ch.after });
  });
  revalidatePath("/", "layout");
  return ok("Settings saved.");
}

const hoursSchema = z.object({ note: f.optStr(160) });
export async function saveHoursAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const hours: { day: number; open: string; close: string; closed: boolean }[] = [];
  for (let day = 0; day < 7; day++) {
    const closed = form.get(`closed_${day}`) === "on";
    const open = String(form.get(`open_${day}`) ?? "");
    const close = String(form.get(`close_${day}`) ?? "");
    if (!closed && (!/^\d{2}:\d{2}$/.test(open) || !/^\d{2}:\d{2}$/.test(close) || close <= open)) return fail("Each open day needs an opening time before the closing time.");
    hours.push({ day, open: open || "09:00", close: close || "21:00", closed });
  }
  const parsed = parseForm(hoursSchema, form);
  if (parsed.error) return parsed.error;
  await db.$transaction(async (tx) => {
    await tx.businessSettings.update({ where: { id: 1 }, data: { openingHours: hours, hoursNote: parsed.data.note } });
    await audit(tx, { userId: user.id, action: "update", entity: "Settings", entityId: "hours", summary: "updated opening hours", after: hours });
  });
  revalidatePath("/", "layout");
  return ok("Opening hours saved.");
}

// ───────── Accounts ─────────

const accountSchema = z.object({
  name: f.str(80, "Name"),
  email: f.email(),
  role: z.enum(["STAFF", "ADMIN"]),
  password: z.string().min(10, "Use at least 10 characters").max(128),
});

export async function createAccountAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(accountSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const existing = await db.user.findUnique({ where: { email: d.email } });
  if (existing) {
    if (existing.role !== "CUSTOMER") return { ok: false, message: "That email already has dashboard access.", errors: { email: "Already a staff/owner account" } };
    return { ok: false, message: "That email belongs to a customer account. Use a different email for dashboard access.", errors: { email: "Customer account" } };
  }
  await db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { name: d.name, email: d.email, role: d.role, passwordHash: await hashPassword(d.password) } });
    await audit(tx, { userId: user.id, action: "create", entity: "User", entityId: u.id, summary: `created ${d.role.toLowerCase()} account for ${d.name}` });
  });
  revalidatePath("/admin/settings");
  return ok(`Account created. Share the password with ${d.name} privately.`);
}

const updateAccountSchema = z.object({ id: f.id(), role: z.enum(["CUSTOMER", "STAFF", "ADMIN"]).optional(), isActive: z.enum(["0", "1"]).optional() });

export async function updateAccountAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(updateAccountSchema, form);
  if (parsed.error) return parsed.error;
  const { id, role, isActive } = parsed.data;
  if (id === user.id) return fail("You can't change your own role or access here.");
  const target = await db.user.findUnique({ where: { id } });
  if (!target) return fail("Account not found.");
  if ((target.role === "ADMIN" && role && role !== "ADMIN") || (target.role === "ADMIN" && isActive === "0")) {
    const admins = await db.user.count({ where: { role: "ADMIN", isActive: true } });
    if (admins <= 1) return fail("Keep at least one active owner account.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { ...(role ? { role } : {}), ...(isActive ? { isActive: isActive === "1" } : {}) } });
    // Changing access signs the user out everywhere.
    await tx.session.deleteMany({ where: { userId: id } });
    await audit(tx, { userId: user.id, action: "update", entity: "User", entityId: id, summary: `${role ? `changed role of ${target.name} to ${role.toLowerCase()}` : isActive === "1" ? `re-enabled ${target.name}` : `disabled ${target.name}`}`, before: { role: target.role, isActive: target.isActive }, after: { role, isActive } });
  });
  revalidatePath("/admin/settings");
  return ok("Account updated.");
}

const resetSchema = z.object({ id: f.id(), password: z.string().min(10, "Use at least 10 characters").max(128) });
export async function resetPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(resetSchema, form);
  if (parsed.error) return parsed.error;
  const target = await db.user.findUnique({ where: { id: parsed.data.id } });
  if (!target || target.role === "CUSTOMER") return fail("Only staff/owner passwords can be reset here.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
    await tx.session.deleteMany({ where: { userId: target.id } });
    await audit(tx, { userId: user.id, action: "update", entity: "User", entityId: target.id, summary: `reset the password of ${target.name}` });
  });
  return ok("Password reset. They've been signed out.");
}

const myPassSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password: z.string().min(10, "Use at least 10 characters").max(128), confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export async function changeMyPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(myPassSchema, form);
  if (parsed.error) return parsed.error;
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, row.passwordHash))) return { ok: false, message: "Current password is incorrect.", errors: { current: "Incorrect" } };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  await db.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id, user.role);
  await audit(db, { userId: user.id, action: "update", entity: "User", entityId: user.id, summary: "changed own password" });
  return ok("Password changed. Other devices were signed out.");
}
