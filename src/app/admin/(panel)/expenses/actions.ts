"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, isoDate, toNum } from "@/lib/format";
import { uploadPrivateFromForm } from "@/lib/media";

const refresh = () => {
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/finance");
  revalidatePath("/admin");
};

const schema = z.object({
  id: f.optId(),
  title: f.str(120, "Title"),
  categoryId: f.id(),
  amount: f.positiveMoney("Amount"),
  date: f.date(),
  paymentMethod: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  unit: z.enum(["RESTAURANT", "MESS", "PG", "GENERAL"]),
  recurrence: z.enum(["NONE", "WEEKLY", "MONTHLY", "YEARLY"]),
  notes: f.optStr(500),
  removeReceipt: f.bool(),
});

export async function saveExpenseAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(schema, form);
  if (parsed.error) return parsed.error;
  const { id, removeReceipt, date, ...d } = parsed.data;
  let receiptKey: string | null = null;
  try {
    receiptKey = await uploadPrivateFromForm(form, "receipt");
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Upload failed", errors: { receipt: e instanceof Error ? e.message : "Upload failed" } };
  }
  const data = { ...d, date: dateOnly(date), ...(receiptKey ? { receiptKey } : removeReceipt ? { receiptKey: null } : {}) };

  if (id) {
    const before = await db.expense.findUnique({ where: { id } });
    if (!before || before.deletedAt) return fail("Expense not found.");
    const ch = diff({ ...before, amount: toNum(before.amount), date: isoDate(before.date) } as Record<string, unknown>, { ...d, date } as Record<string, unknown>);
    await db.$transaction(async (tx) => {
      await tx.expense.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "update", entity: "Expense", entityId: id, summary: `edited expense "${d.title}"${"amount" in ch.after ? ` (₹${toNum(before.amount)} → ₹${d.amount})` : ""}`, before: ch.before, after: ch.after });
    });
    if ((receiptKey || removeReceipt) && before.receiptKey) await db.privateFile.delete({ where: { id: before.receiptKey } }).catch(() => {});
    refresh();
    return ok("Expense updated.");
  }
  await db.$transaction(async (tx) => {
    const e = await tx.expense.create({ data: { ...data, createdById: user.id } });
    await audit(tx, { userId: user.id, action: "create", entity: "Expense", entityId: e.id, summary: `recorded expense "${d.title}" ₹${d.amount}`, after: { ...d, date } });
  });
  refresh();
  return ok("Expense recorded.");
}

/** Soft delete: the row stays (with who/when in the audit log) and is excluded from totals. */
export async function deleteExpenseAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const e = await db.expense.findUnique({ where: { id } });
  if (!e) return fail("Expense not found.");
  const restoring = !!e.deletedAt;
  await db.$transaction(async (tx) => {
    await tx.expense.update({ where: { id }, data: { deletedAt: restoring ? null : new Date() } });
    await audit(tx, { userId: user.id, action: restoring ? "restore" : "delete", entity: "Expense", entityId: id, summary: `${restoring ? "restored" : "deleted"} expense "${e.title}" ₹${toNum(e.amount)}`, before: { title: e.title, amount: toNum(e.amount), date: isoDate(e.date) } });
  });
  refresh();
  return ok(restoring ? "Expense restored." : "Expense deleted (kept in the deleted list for audit).");
}

/** Record the next occurrence of a recurring expense (same details, next due date). */
export async function repeatExpenseAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const e = await db.expense.findUnique({ where: { id } });
  if (!e || e.recurrence === "NONE") return fail("Not a recurring expense.");
  const next = new Date(e.date);
  if (e.recurrence === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
  if (e.recurrence === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + 1);
  if (e.recurrence === "YEARLY") next.setUTCFullYear(next.getUTCFullYear() + 1);
  const exists = await db.expense.findFirst({ where: { title: e.title, categoryId: e.categoryId, date: next, deletedAt: null } });
  if (exists) return fail(`Already recorded for ${isoDate(next)}.`);
  await db.$transaction(async (tx) => {
    const n = await tx.expense.create({
      data: { title: e.title, categoryId: e.categoryId, amount: e.amount, date: next, paymentMethod: e.paymentMethod, unit: e.unit, notes: e.notes, recurrence: e.recurrence, createdById: user.id },
    });
    await audit(tx, { userId: user.id, action: "create", entity: "Expense", entityId: n.id, summary: `recorded recurring "${e.title}" for ${isoDate(next)}` });
  });
  refresh();
  return ok(`Recorded "${e.title}" for ${isoDate(next)}. Edit it if the amount changed.`);
}

const catSchema = z.object({ id: f.optId(), name: f.str(50, "Name"), color: f.optStr(9), isActive: f.bool() });

export async function saveExpenseCategoryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(catSchema, form);
  if (parsed.error) return parsed.error;
  const { id, ...d } = parsed.data;
  const clash = await db.expenseCategory.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "Category exists.", errors: { name: "Already exists" } };
  await db.$transaction(async (tx) => {
    const c = id ? await tx.expenseCategory.update({ where: { id }, data: d }) : await tx.expenseCategory.create({ data: { ...d, isActive: true } });
    await audit(tx, { userId: user.id, action: id ? "update" : "create", entity: "ExpenseCategory", entityId: c.id, summary: `${id ? "edited" : "added"} expense category ${d.name}` });
  });
  refresh();
  return ok("Category saved.");
}
