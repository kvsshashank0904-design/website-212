"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { applyMovement } from "@/lib/inventory";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, toNum, todayISO, qty as fq } from "@/lib/format";

const refresh = (id?: string) => {
  revalidatePath("/admin/inventory");
  if (id) revalidatePath(`/admin/inventory/${id}`);
  revalidatePath("/admin");
};

const itemSchema = z.object({
  id: f.optId(),
  name: f.str(80, "Name"),
  category: f.str(40, "Category"),
  unit: f.str(16, "Unit"),
  minStock: f.qty("Minimum level"),
  costPerUnit: f.optMoney(),
  supplierId: f.optId(),
  notes: f.optStr(300),
  openingQty: f.optMoney(),
});

export async function saveInventoryItemAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(itemSchema, form);
  if (parsed.error) return parsed.error;
  const { id, openingQty, costPerUnit, ...d } = parsed.data;
  const clash = await db.inventoryItem.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "An item with that name exists.", errors: { name: "Already exists" } };

  if (id) {
    const before = await db.inventoryItem.findUniqueOrThrow({ where: { id } });
    // Quantity is never edited here — only through movements, so history stays truthful.
    const data = { ...d, ...(costPerUnit !== null ? { costPerUnit } : {}) };
    const ch = diff({ ...before, minStock: toNum(before.minStock), costPerUnit: toNum(before.costPerUnit) } as Record<string, unknown>, data as Record<string, unknown>);
    await db.$transaction(async (tx) => {
      await tx.inventoryItem.update({ where: { id }, data });
      if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "InventoryItem", entityId: id, summary: `edited stock item ${d.name}`, before: ch.before, after: ch.after });
    });
    refresh(id);
    return ok("Item saved.");
  }
  const item = await db.$transaction(async (tx) => {
    const it = await tx.inventoryItem.create({ data: { ...d, costPerUnit: costPerUnit ?? 0 } });
    if (openingQty && openingQty > 0) {
      await applyMovement(tx, { itemId: it.id, type: "OPENING", delta: openingQty, unitCost: costPerUnit, note: "Opening stock", userId: user.id });
    }
    await audit(tx, { userId: user.id, action: "create", entity: "InventoryItem", entityId: it.id, summary: `added stock item ${d.name}` });
    return it;
  });
  refresh(item.id);
  return ok(`${item.name} added.`);
}

export async function archiveInventoryItemAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const it = await db.inventoryItem.findUnique({ where: { id }, include: { _count: { select: { movements: true, recipe: true } } } });
  if (!it) return fail("Item not found.");
  await db.$transaction(async (tx) => {
    if (it._count.movements === 0 && it._count.recipe === 0) await tx.inventoryItem.delete({ where: { id } });
    else await tx.inventoryItem.update({ where: { id }, data: { isActive: !it.isActive } });
    await audit(tx, { userId: user.id, action: it._count.movements ? (it.isActive ? "archive" : "restore") : "delete", entity: "InventoryItem", entityId: id, summary: `${it._count.movements ? (it.isActive ? "archived" : "restored") : "deleted"} stock item ${it.name}` });
  });
  refresh();
  return ok(it._count.movements ? (it.isActive ? `${it.name} archived (history kept).` : `${it.name} restored.`) : `${it.name} deleted.`);
}

const moveSchema = z.object({
  itemId: f.id(),
  type: z.enum(["PURCHASE", "CONSUMPTION", "WASTAGE", "ADJUSTMENT", "RETURN"]),
  quantity: f.qty("Quantity"),
  unitCost: f.optMoney(),
  note: f.optStr(300),
  date: f.optDate(),
  recordExpense: f.bool(),
  paymentMethod: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]).optional()),
  expiryDate: f.optDate(),
  batchCode: f.optStr(40),
});

export async function recordMovementAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(moveSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const item = await db.inventoryItem.findUnique({ where: { id: d.itemId } });
  if (!item) return fail("Item not found.");

  // ADJUSTMENT: the owner enters the counted quantity; we record the difference.
  let delta: number;
  if (d.type === "ADJUSTMENT") delta = Math.round((d.quantity - toNum(item.quantity)) * 1000) / 1000;
  else if (d.type === "PURCHASE") delta = d.quantity;
  else delta = -d.quantity;
  if (delta === 0) return fail(d.type === "ADJUSTMENT" ? "Counted quantity matches the current stock — nothing to adjust." : "Quantity must be more than 0.");
  if (d.type === "PURCHASE" && d.recordExpense && !d.unitCost) return { ok: false, message: "Enter the cost per unit to record the expense.", errors: { unitCost: "Required to record an expense" } };

  try {
    await db.$transaction(async (tx) => {
      let expenseId: string | null = null;
      if (d.type === "PURCHASE" && d.recordExpense && d.unitCost) {
        const cat = await tx.expenseCategory.upsert({ where: { name: "Inventory purchases" }, update: {}, create: { name: "Inventory purchases", color: "#b45f2a" } });
        const exp = await tx.expense.create({
          data: {
            title: `${item.name} — ${fq(d.quantity)} ${item.unit}`,
            categoryId: cat.id,
            amount: Math.round(d.quantity * d.unitCost * 100) / 100,
            date: dateOnly(d.date ?? todayISO()),
            paymentMethod: d.paymentMethod ?? "CASH",
            unit: "RESTAURANT",
            notes: d.note,
            createdById: user.id,
          },
        });
        expenseId = exp.id;
      }
      const m = await applyMovement(tx, {
        itemId: item.id,
        type: d.type,
        delta,
        unitCost: d.unitCost,
        note: d.note,
        expenseId,
        userId: user.id,
        batch: d.type === "PURCHASE" && (d.expiryDate || d.batchCode) ? { code: d.batchCode, expiryDate: d.expiryDate ? dateOnly(d.expiryDate) : null, receivedOn: dateOnly(d.date ?? todayISO()) } : null,
      });
      await audit(tx, {
        userId: user.id,
        action: "stock",
        entity: "InventoryItem",
        entityId: item.id,
        summary: `${d.type.toLowerCase()} ${delta > 0 ? "+" : ""}${fq(delta)} ${item.unit} ${item.name} (now ${fq(m.balanceAfter)})${expenseId ? " + expense" : ""}`,
        before: { quantity: toNum(item.quantity) },
        after: { quantity: toNum(m.balanceAfter) },
      });
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't record the movement.");
  }
  refresh(item.id);
  revalidatePath("/admin/expenses");
  return ok("Stock updated.");
}

const supplierSchema = z.object({ id: f.optId(), name: f.str(80, "Name"), phone: f.optPhone(), notes: f.optStr(300) });

export async function saveSupplierAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(supplierSchema, form);
  if (parsed.error) return parsed.error;
  const { id, ...d } = parsed.data;
  const clash = await db.supplier.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "Supplier already exists.", errors: { name: "Already exists" } };
  await db.$transaction(async (tx) => {
    const s = id ? await tx.supplier.update({ where: { id }, data: d }) : await tx.supplier.create({ data: d });
    await audit(tx, { userId: user.id, action: id ? "update" : "create", entity: "Supplier", entityId: s.id, summary: `${id ? "edited" : "added"} supplier ${d.name}` });
  });
  refresh();
  return ok("Supplier saved.");
}

const discardSchema = z.object({ batchId: f.id(), note: f.optStr(200) });

/** Write off what is left of a batch (e.g. expired milk) as wastage, taken from that exact lot. */
export async function discardBatchAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(discardSchema, form);
  if (parsed.error) return parsed.error;
  const b = await db.inventoryBatch.findUnique({ where: { id: parsed.data.batchId }, include: { item: true } });
  if (!b) return fail("Batch not found.");
  const left = toNum(b.remaining);
  if (left <= 0) return fail("Nothing left in this batch.");
  try {
    await db.$transaction(async (tx) => {
      await applyMovement(tx, { itemId: b.itemId, type: "WASTAGE", delta: -left, note: parsed.data.note ?? `Discarded ${b.expiryDate ? "expired " : ""}batch${b.batchCode ? " " + b.batchCode : ""}`, userId: user.id, fromBatchId: b.id, allowNegative: true });
      await tx.inventoryBatch.update({ where: { id: b.id }, data: { remaining: 0 } });
      await audit(tx, { userId: user.id, action: "stock", entity: "InventoryItem", entityId: b.itemId, summary: `discarded ${fq(left)} ${b.item.unit} ${b.item.name} (batch)` });
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't discard the batch.");
  }
  refresh(b.itemId);
  return ok("Batch written off as wastage.");
}
