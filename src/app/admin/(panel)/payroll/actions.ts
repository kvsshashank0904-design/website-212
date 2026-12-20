"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, todayISO } from "@/lib/format";

const schema = z.object({
  workerId: f.id(),
  type: z.enum(["ADVANCE", "DEDUCTION", "BONUS", "OVERTIME"]),
  amount: f.money("Amount"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Pick a month"),
  date: f.date("Date"),
  note: f.optStr(200),
});

/** Advances, deductions, bonuses and manual overtime — always entered (and so approved) by the owner. */
export async function addAdjustmentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(schema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.amount <= 0) return { ok: false, message: "Amount must be more than zero.", errors: { amount: "Must be > 0" } };
  if (d.date > todayISO()) return { ok: false, message: "Date can't be in the future.", errors: { date: "Future date" } };
  if (d.type === "DEDUCTION" && !d.note) return { ok: false, message: "Give a reason for the deduction.", errors: { note: "Required for deductions" } };
  const w = await db.worker.findUnique({ where: { id: d.workerId }, select: { name: true } });
  if (!w) return fail("Staff member not found.");
  await db.$transaction(async (tx) => {
    const a = await tx.salaryAdjustment.create({ data: { workerId: d.workerId, type: d.type, amount: d.amount, month: dateOnly(`${d.month}-01`), date: dateOnly(d.date), note: d.note, approvedById: user.id } });
    await audit(tx, { userId: user.id, action: "create", entity: "SalaryAdjustment", entityId: a.id, summary: `${d.type.toLowerCase()} ₹${d.amount} for ${w.name} (${d.month})${d.note ? ` — ${d.note}` : ""}` });
  });
  revalidatePath("/admin/payroll");
  revalidatePath(`/admin/staff/${d.workerId}`);
  return ok("Saved.");
}

export async function deleteAdjustmentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const a = await db.salaryAdjustment.findUnique({ where: { id }, include: { worker: { select: { name: true } } } });
  if (!a) return fail("Already removed.");
  await db.$transaction(async (tx) => {
    await tx.salaryAdjustment.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "SalaryAdjustment", entityId: id, summary: `removed ${a.type.toLowerCase()} ₹${a.amount} for ${a.worker.name}` });
  });
  revalidatePath("/admin/payroll");
  return ok("Removed.");
}
