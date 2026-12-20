"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, todayISO } from "@/lib/format";
import { receivePurchaseOrder, type ReceiveLine } from "@/lib/purchasing";
import { uploadPrivateFromForm } from "@/lib/media";

const refresh = (id?: string) => {
  revalidatePath("/admin/purchases");
  revalidatePath("/admin/inventory");
  if (id) revalidatePath(`/admin/purchases/${id}`);
};

const lineSchema = z.array(z.object({ itemId: z.string().min(1).max(40), quantity: z.number().positive().max(1_000_000), unitCost: z.number().min(0).max(1_000_000) })).min(1, "Add at least one item").max(100);
const createSchema = z.object({
  supplierId: f.optId(),
  lines: z.string().max(20_000),
  expectedOn: f.optDate(),
  notes: f.optStr(500),
  placeNow: f.bool(),
});

export async function createPurchaseOrderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(createSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  let lines: z.infer<typeof lineSchema>;
  try {
    lines = lineSchema.parse(JSON.parse(d.lines));
  } catch {
    return fail("Add at least one item with a quantity.");
  }
  const ids = new Set(lines.map((l) => l.itemId));
  if (ids.size !== lines.length) return fail("Each item can appear only once.");
  const count = await db.inventoryItem.count({ where: { id: { in: [...ids] }, isActive: true } });
  if (count !== ids.size) return fail("An item is no longer available.");
  const total = Math.round(lines.reduce((s, l) => s + l.quantity * l.unitCost, 0) * 100) / 100;
  const po = await db.$transaction(async (tx) => {
    const p = await tx.purchaseOrder.create({
      data: {
        supplierId: d.supplierId,
        status: d.placeNow ? "ORDERED" : "DRAFT",
        orderedOn: d.placeNow ? dateOnly(todayISO()) : null,
        expectedOn: d.expectedOn ? dateOnly(d.expectedOn) : null,
        notes: d.notes,
        total,
        createdById: user.id,
        lines: { create: lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitCost: l.unitCost })) },
      },
    });
    await audit(tx, { userId: user.id, action: "create", entity: "PurchaseOrder", entityId: p.id, summary: `created purchase order #${p.number} (${lines.length} items, ₹${total})` });
    return p;
  });
  refresh();
  redirect(`/admin/purchases/${po.id}`);
}

const statusSchema = z.object({ id: f.id(), to: z.enum(["ORDERED", "CANCELLED"]) });

export async function setPurchaseStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(statusSchema, form);
  if (parsed.error) return parsed.error;
  const { id, to } = parsed.data;
  const allowedFrom = to === "ORDERED" ? ["DRAFT"] : ["DRAFT", "ORDERED"];
  const res = await db.purchaseOrder.updateMany({ where: { id, status: { in: allowedFrom as ("DRAFT" | "ORDERED")[] } }, data: { status: to, ...(to === "ORDERED" ? { orderedOn: dateOnly(todayISO()) } : {}) } });
  if (res.count !== 1) return fail("This purchase order can't be changed any more.");
  const po = await db.purchaseOrder.findUniqueOrThrow({ where: { id } });
  await audit(db, { userId: user.id, action: "status", entity: "PurchaseOrder", entityId: id, summary: `marked purchase order #${po.number} ${to.toLowerCase()}` });
  refresh(id);
  return ok(to === "ORDERED" ? "Marked as ordered." : "Purchase order cancelled.");
}

const receiveSchema = z.object({
  id: f.id(),
  receivedOn: f.date("Received date"),
  invoiceNumber: f.optStr(60),
  recordExpense: f.bool(),
  paymentMethod: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
});

export async function receivePurchaseAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(receiveSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.receivedOn > todayISO()) return { ok: false, message: "Received date can't be in the future.", errors: { receivedOn: "Future date" } };
  const po = await db.purchaseOrder.findUnique({ where: { id: d.id }, include: { lines: true } });
  if (!po) return fail("Purchase order not found.");

  const lines: ReceiveLine[] = [];
  for (const l of po.lines) {
    const q = Number(form.get(`qty_${l.id}`));
    const c = Number(form.get(`cost_${l.id}`));
    const e = String(form.get(`exp_${l.id}`) ?? "");
    if (!Number.isFinite(q) || q < 0 || q > 1_000_000) return fail("Enter a valid received quantity for every line (0 if not delivered).");
    if (!Number.isFinite(c) || c < 0) return fail("Enter a valid cost for every line.");
    if (e && !/^\d{4}-\d{2}-\d{2}$/.test(e)) return fail("Expiry dates must be valid dates.");
    lines.push({ lineId: l.id, receivedQty: q, unitCost: c, expiryDate: e ? dateOnly(e) : null });
  }
  if (lines.every((l) => l.receivedQty === 0)) return fail("Nothing received — enter the delivered quantities.");

  let invoiceFileId: string | null = null;
  try {
    invoiceFileId = await uploadPrivateFromForm(form, "invoice");
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Invoice upload failed.");
  }
  try {
    const r = await db.$transaction(async (tx) => {
      const res = await receivePurchaseOrder(tx, po.id, lines, { userId: user.id, receivedOn: dateOnly(d.receivedOn), recordExpense: d.recordExpense, paymentMethod: d.paymentMethod, invoiceNumber: d.invoiceNumber, invoiceFileId });
      await audit(tx, { userId: user.id, action: "stock", entity: "PurchaseOrder", entityId: po.id, summary: `received purchase order #${res.number} (₹${res.total})${res.expenseId ? " + expense" : ""}` });
      return res;
    });
    refresh(po.id);
    revalidatePath("/admin/expenses");
    return ok(`Goods received — stock updated (₹${r.total}).`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't receive the order.");
  }
}
