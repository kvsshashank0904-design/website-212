"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AttendanceStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/forms";
import { dateOnly, isoDate, toNum, todayISO } from "@/lib/format";
import { computeAttendance } from "@/lib/attendance-calc";
import { getSettings } from "@/lib/settings";

const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "HOLIDAY", "WEEK_OFF"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const refresh = () => {
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/staff");
  revalidatePath("/admin/payroll");
  revalidatePath("/admin");
};

type Snapshot = { status: string; checkIn: string | null; checkOut: string | null; breakMinutes: number | null; notes: string | null };
const snap = (r: { status: string; checkIn: string | null; checkOut: string | null; breakMinutes: number | null; notes: string | null }): Snapshot => ({
  status: r.status,
  checkIn: r.checkIn,
  checkOut: r.checkOut,
  breakMinutes: r.breakMinutes,
  notes: r.notes,
});

/**
 * A change only "fills in" a record when every field that already had a value keeps it
 * (e.g. adding today's check-out). Anything else — changing status or times, clearing,
 * or editing a past day — is a correction: owner only, with a reason, fully logged.
 */
function isFillIn(before: Snapshot, after: Snapshot, date: string) {
  if (date !== todayISO()) return false;
  return (Object.keys(before) as (keyof Snapshot)[]).every((k) => before[k] === null || before[k] === after[k]);
}

/** Saves the day's register in one transaction. Blank status = leave unmarked (or clear). */
export async function saveAttendanceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("attendance");
  const date = String(form.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Pick a date.");
  if (date > todayISO()) return fail("Attendance can't be marked for a future date.");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300);
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin && date !== todayISO()) return fail("Only the owner can change attendance for past days.");

  const ids = [...new Set(form.getAll("workerId").map(String).filter((x) => /^[a-z0-9]+$/i.test(x)))];
  const s = await getSettings();
  const [workers, existing] = await Promise.all([
    db.worker.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, isActive: true, joiningDate: true, shiftStart: true } }),
    db.attendance.findMany({ where: { date: dateOnly(date), workerId: { in: ids } } }),
  ]);

  type Op = { kind: "upsert"; workerId: string; name: string; data: Prisma.AttendanceUncheckedCreateInput; before?: (typeof existing)[number]; correction: boolean } | { kind: "clear"; name: string; before: (typeof existing)[number] };
  const ops: Op[] = [];
  const errors: string[] = [];

  for (const w of workers) {
    const status = String(form.get(`status_${w.id}`) ?? "");
    const before = existing.find((e) => e.workerId === w.id);
    const ci = String(form.get(`in_${w.id}`) ?? "");
    const co = String(form.get(`out_${w.id}`) ?? "");
    const br = String(form.get(`break_${w.id}`) ?? "");
    const notes = String(form.get(`notes_${w.id}`) ?? "").trim().slice(0, 300) || null;

    if (!status) {
      if (before) ops.push({ kind: "clear", name: w.name, before });
      continue;
    }
    if (!STATUSES.includes(status as AttendanceStatus)) continue;
    if (!before && !w.isActive) {
      errors.push(`${w.name} is inactive`);
      continue;
    }
    if (w.joiningDate && date < isoDate(w.joiningDate)) {
      errors.push(`${w.name} joined on ${isoDate(w.joiningDate)}`);
      continue;
    }
    const working = status === "PRESENT" || status === "HALF_DAY";
    const checkIn = working && ci ? (time.safeParse(ci).success ? ci : "bad") : null;
    const checkOut = working && co ? (time.safeParse(co).success ? co : "bad") : null;
    if (checkIn === "bad" || checkOut === "bad") {
      errors.push(`${w.name}: use 24-hour time like 09:30`);
      continue;
    }
    const breakMinutes = working && br ? Math.max(0, Math.min(600, Math.round(Number(br) || 0))) : null;
    const calc = computeAttendance({ status, checkIn, checkOut, breakMinutes, shiftStart: w.shiftStart || s.shiftStart, graceMinutes: s.lateGraceMinutes, standardHours: toNum(s.standardShiftHours) });
    if (!calc.ok) {
      errors.push(`${w.name}: ${calc.error}`);
      continue;
    }
    const next: Snapshot = { status, checkIn, checkOut, breakMinutes, notes };
    if (before && JSON.stringify(snap(before)) === JSON.stringify(next)) continue; // unchanged
    const correction = !!before && !isFillIn(snap(before), next, date);
    ops.push({
      kind: "upsert",
      workerId: w.id,
      name: w.name,
      before,
      correction,
      data: { workerId: w.id, date: dateOnly(date), status: status as AttendanceStatus, checkIn, checkOut, breakMinutes, notes, hours: calc.hours, isLate: calc.isLate, lateMinutes: calc.lateMinutes, overtimeHours: calc.overtimeHours, markedById: user.id },
    });
  }

  if (errors.length) return { ok: false, message: `Nothing saved. ${errors.join("; ")}.` };
  const corrections = ops.filter((o) => o.kind === "clear" || o.correction);
  if (corrections.length && !isAdmin) return fail(`Only the owner can change existing entries (${corrections.map((c) => c.name).join(", ")}). You can still fill in today's missing check-outs.`);
  if (corrections.length && reason.length < 3) return { ok: false, message: `Give a reason for changing existing entries (${corrections.map((c) => c.name).join(", ")}).`, errors: { reason: "Required when correcting attendance" } };
  if (!ops.length) return ok("No changes.");

  await db.$transaction(async (tx) => {
    for (const op of ops) {
      if (op.kind === "clear") {
        await tx.attendance.delete({ where: { id: op.before.id } });
        await tx.attendanceCorrection.create({ data: { attendanceId: null, workerId: op.before.workerId, date: op.before.date, previous: snap(op.before), reason, correctedById: user.id } });
        continue;
      }
      const { workerId, date: d, ...rest } = op.data;
      const rec = await tx.attendance.upsert({ where: { workerId_date: { workerId, date: d as Date } }, update: rest, create: op.data });
      if (op.correction && op.before) {
        await tx.attendanceCorrection.create({ data: { attendanceId: rec.id, workerId, date: rec.date, previous: snap(op.before), next: snap(rec), reason, correctedById: user.id } });
      }
    }
    const added = ops.filter((o) => o.kind === "upsert" && !o.before).length;
    const filled = ops.filter((o) => o.kind === "upsert" && o.before && !o.correction).length;
    await audit(tx, {
      userId: user.id,
      action: corrections.length ? "update" : "create",
      entity: "Attendance",
      summary: `attendance ${date}: ${added} marked${filled ? `, ${filled} completed` : ""}${corrections.length ? `, ${corrections.length} corrected (“${reason}”)` : ""}`,
    });
  });
  refresh();
  return ok(`Attendance saved for ${date}${corrections.length ? ` · ${corrections.length} correction${corrections.length > 1 ? "s" : ""} logged` : ""}.`);
}


const nowHHMM = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 16);
const quickSchema = z.object({ workerId: z.string().min(1).max(40).regex(/^[a-z0-9]+$/i) });

/** One-tap check-in for today (current India time). Refuses if already checked in. */
export async function checkInAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("attendance");
  const p = quickSchema.safeParse({ workerId: form.get("workerId") });
  if (!p.success) return fail("Invalid worker.");
  const today = todayISO();
  const [w, s, existing] = await Promise.all([
    db.worker.findUnique({ where: { id: p.data.workerId } }),
    getSettings(),
    db.attendance.findUnique({ where: { workerId_date: { workerId: p.data.workerId, date: dateOnly(today) } } }),
  ]);
  if (!w || !w.isActive) return fail("Worker not found or inactive.");
  if (existing?.checkIn) return fail(`${w.name} already checked in at ${existing.checkIn}.`);
  if (existing && existing.status !== "PRESENT" && existing.status !== "HALF_DAY") return fail(`${w.name} is marked ${existing.status.toLowerCase().replace("_", " ")} today — change it in the register first.`);
  const t = nowHHMM();
  const calc = computeAttendance({ status: existing?.status ?? "PRESENT", checkIn: t, checkOut: null, breakMinutes: null, shiftStart: w.shiftStart || s.shiftStart, graceMinutes: s.lateGraceMinutes, standardHours: toNum(s.standardShiftHours) });
  if (!calc.ok) return fail(calc.error);
  await db.attendance.upsert({
    where: { workerId_date: { workerId: w.id, date: dateOnly(today) } },
    update: { checkIn: t, isLate: calc.isLate, lateMinutes: calc.lateMinutes, markedById: user.id },
    create: { workerId: w.id, date: dateOnly(today), status: "PRESENT", checkIn: t, isLate: calc.isLate, lateMinutes: calc.lateMinutes, markedById: user.id },
  });
  refresh();
  return ok(`${w.name} checked in at ${t}${calc.isLate ? ` (late by ${calc.lateMinutes} min)` : ""}.`);
}

/** One-tap check-out for today. Requires a check-in; computes hours and overtime. */
export async function checkOutAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("attendance");
  const p = quickSchema.safeParse({ workerId: form.get("workerId") });
  if (!p.success) return fail("Invalid worker.");
  const today = todayISO();
  const [w, s, rec] = await Promise.all([
    db.worker.findUnique({ where: { id: p.data.workerId } }),
    getSettings(),
    db.attendance.findUnique({ where: { workerId_date: { workerId: p.data.workerId, date: dateOnly(today) } } }),
  ]);
  if (!w) return fail("Worker not found.");
  if (!rec?.checkIn) return fail(`${w.name} hasn't checked in today.`);
  if (rec.checkOut) return fail(`${w.name} already checked out at ${rec.checkOut}.`);
  const t = nowHHMM();
  const calc = computeAttendance({ status: rec.status, checkIn: rec.checkIn, checkOut: t, breakMinutes: rec.breakMinutes, shiftStart: w.shiftStart || s.shiftStart, graceMinutes: s.lateGraceMinutes, standardHours: toNum(s.standardShiftHours) });
  if (!calc.ok) return fail(calc.error);
  await db.attendance.update({ where: { id: rec.id }, data: { checkOut: t, hours: calc.hours, overtimeHours: calc.overtimeHours, markedById: user.id } });
  refresh();
  return ok(`${w.name} checked out at ${t} · ${calc.hours ?? 0} h worked.`);
}
