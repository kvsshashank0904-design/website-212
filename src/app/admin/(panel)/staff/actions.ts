"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, isoDate, toNum, todayISO } from "@/lib/format";
import { deleteMediaIfUnused, uploadImageFromForm, uploadPrivateFromForm } from "@/lib/media";
import { suggestWage } from "@/lib/payroll";
import { getSettings } from "@/lib/settings";

const refresh = (id?: string) => {
  revalidatePath("/admin/staff");
  if (id) revalidatePath(`/admin/staff/${id}`);
  revalidatePath("/", "layout");
};

const workerSchema = z.object({
  id: f.optId(),
  name: f.str(80, "Name"),
  role: f.str(60, "Job role"),
  phone: f.optPhone(),
  email: f.optEmail(),
  employeeCode: f.optStr(20),
  department: f.optStr(60),
  shiftStart: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM").nullable()),
  joiningDate: f.optDate(),
  wageType: z.enum(["MONTHLY", "DAILY", "HOURLY"]),
  wageRate: f.money("Wage"),
  emergencyContact: f.optStr(120),
  notes: f.optStr(1000),
  isActive: f.bool(),
  isPublic: f.bool(),
  publicTitle: f.optStr(60),
  publicBio: f.optStr(300),
  sortOrder: f.optInt(0, 1000),
  removeImage: f.bool(),
});

export async function saveWorkerAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(workerSchema, form);
  if (parsed.error) return parsed.error;
  const { id, removeImage, joiningDate, sortOrder, ...d } = parsed.data;
  let photoId: string | null = null;
  try {
    photoId = await uploadImageFromForm(form, "image", "staff", d.name);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Photo upload failed.");
  }
  if (d.employeeCode) {
    const clash = await db.worker.findFirst({ where: { employeeCode: d.employeeCode, ...(id ? { NOT: { id } } : {}) }, select: { name: true } });
    if (clash) return { ok: false, message: `Employee ID ${d.employeeCode} is already used by ${clash.name}.`, errors: { employeeCode: "Already in use" } };
  }
  const data = { ...d, joiningDate: joiningDate ? dateOnly(joiningDate) : null, ...(sortOrder !== null ? { sortOrder } : {}), ...(photoId ? { photoId } : removeImage ? { photoId: null } : {}) };

  if (id) {
    const before = await db.worker.findUniqueOrThrow({ where: { id } });
    const ch = diff({ ...before, wageRate: toNum(before.wageRate), joiningDate: isoDate(before.joiningDate) || null } as Record<string, unknown>, { ...d, joiningDate } as Record<string, unknown>);
    await db.$transaction(async (tx) => {
      await tx.worker.update({ where: { id }, data });
      if (before.wageType !== d.wageType || toNum(before.wageRate) !== d.wageRate) {
        await tx.wageHistory.create({ data: { workerId: id, wageType: d.wageType, wageRate: d.wageRate, effectiveFrom: dateOnly(todayISO()) } });
      }
      if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "Worker", entityId: id, summary: `edited staff profile of ${d.name}`, before: ch.before, after: ch.after });
    });
    if ((photoId || removeImage) && before.photoId) await deleteMediaIfUnused(before.photoId);
    refresh(id);
    return ok("Profile saved.");
  }
  const w = await db.$transaction(async (tx) => {
    const w = await tx.worker.create({ data });
    await tx.wageHistory.create({ data: { workerId: w.id, wageType: d.wageType, wageRate: d.wageRate, effectiveFrom: data.joiningDate ?? dateOnly(todayISO()) } });
    await audit(tx, { userId: user.id, action: "create", entity: "Worker", entityId: w.id, summary: `added staff member ${d.name}` });
    return w;
  });
  refresh();
  redirect(`/admin/staff/${w.id}`);
}

const logSchema = z.object({
  workerId: f.id(),
  date: f.date(),
  type: z.enum(["ATTENDANCE_NOTE", "INCIDENT", "PERFORMANCE", "CUSTOMER_COMPLAINT", "RECOGNITION", "DISCIPLINARY", "OTHER"]),
  description: f.str(2000, "Description"),
});

export async function addWorkerLogAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(logSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  let attachmentKey: string | null = null;
  try {
    attachmentKey = await uploadPrivateFromForm(form, "attachment");
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Upload failed.");
  }
  await db.$transaction(async (tx) => {
    const l = await tx.workerLog.create({ data: { ...d, date: dateOnly(d.date), attachmentKey, createdById: user.id } });
    await audit(tx, { userId: user.id, action: "create", entity: "WorkerLog", entityId: l.id, summary: `added a ${d.type.toLowerCase().replace(/_/g, " ")} note`, after: { workerId: d.workerId, type: d.type, date: d.date } });
  });
  refresh(d.workerId);
  return ok("Note added.");
}

export async function deleteWorkerLogAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const l = await db.workerLog.findUnique({ where: { id } });
  if (!l) return fail("Note not found.");
  await db.$transaction(async (tx) => {
    await tx.workerLog.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "WorkerLog", entityId: id, summary: "deleted a staff note", before: { workerId: l.workerId, type: l.type, date: isoDate(l.date), description: l.description } });
  });
  if (l.attachmentKey) await db.privateFile.delete({ where: { id: l.attachmentKey } }).catch(() => {});
  refresh(l.workerId);
  return ok("Note deleted (kept in the activity log).");
}

const salarySchema = z.object({
  workerId: f.id(),
  periodStart: f.date("Period start"),
  periodEnd: f.date("Period end"),
  amount: f.money("Amount"),
  status: z.enum(["PAID", "PARTIAL", "PENDING"]),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  paidOn: f.optDate(),
  notes: f.optStr(500),
  alsoExpense: f.bool(),
});

export async function recordSalaryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(salarySchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.periodEnd < d.periodStart) return { ok: false, message: "Period end is before the start.", errors: { periodEnd: "Check the dates" } };
  if (d.status !== "PENDING" && !d.paidOn) return { ok: false, message: "Enter the payment date.", errors: { paidOn: "Required" } };
  const [worker, att, s] = await Promise.all([
    db.worker.findUniqueOrThrow({ where: { id: d.workerId } }),
    db.attendance.findMany({ where: { workerId: d.workerId, date: { gte: dateOnly(d.periodStart), lte: dateOnly(d.periodEnd) } } }),
    getSettings(),
  ]);
  const suggestion = suggestWage(worker, att, s, d.periodStart);
  await db.$transaction(async (tx) => {
    const p = await tx.salaryPayment.create({
      data: { workerId: d.workerId, periodStart: dateOnly(d.periodStart), periodEnd: dateOnly(d.periodEnd), amount: d.amount, calculatedAmount: suggestion.suggested, status: d.status, method: d.method, paidOn: d.paidOn ? dateOnly(d.paidOn) : null, notes: d.notes },
    });
    if (d.alsoExpense && d.status !== "PENDING" && d.amount > 0) {
      const cat = await tx.expenseCategory.upsert({ where: { name: "Staff salaries" }, update: {}, create: { name: "Staff salaries", color: "#4f6b3a" } });
      await tx.expense.create({ data: { title: `Salary — ${worker.name} (${d.periodStart} to ${d.periodEnd})`, categoryId: cat.id, amount: d.amount, date: dateOnly(d.paidOn!), paymentMethod: d.method, unit: "GENERAL", createdById: user.id } });
    }
    await audit(tx, { userId: user.id, action: "payment", entity: "SalaryPayment", entityId: p.id, summary: `recorded ${d.status.toLowerCase()} salary ₹${d.amount} for ${worker.name}`, after: { ...d, suggested: suggestion.suggested } });
  });
  refresh(d.workerId);
  revalidatePath("/admin/expenses");
  return ok("Salary payment recorded.");
}

export async function deleteSalaryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const p = await db.salaryPayment.findUnique({ where: { id } });
  if (!p) return fail("Payment not found.");
  await db.$transaction(async (tx) => {
    await tx.salaryPayment.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "SalaryPayment", entityId: id, summary: `deleted a salary record of ₹${toNum(p.amount)}`, before: { workerId: p.workerId, amount: toNum(p.amount), periodStart: isoDate(p.periodStart) } });
  });
  refresh(p.workerId);
  return ok("Salary record deleted. If it was also recorded as an expense, delete that expense too.");
}
