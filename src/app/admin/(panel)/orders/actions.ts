"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { deductStockForOrder } from "@/lib/inventory";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { toNum } from "@/lib/format";
import { ORDER_STATUS } from "@/lib/labels";

// Allowed transitions. COMPLETED and CANCELLED are final, so stock can never be deducted twice
// and a completed (stock-deducted) order can't silently be cancelled.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "PREPARING", "READY", "COMPLETED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "READY", "COMPLETED", "CANCELLED"],
  PREPARING: ["READY", "COMPLETED", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const statusSchema = z.object({
  id: f.id(),
  status: z.enum(["PENDING", "CONFIRMED", "PREPARING", "READY", "COMPLETED", "CANCELLED"]),
  note: f.optStr(300),
});

export async function setOrderStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("orders");
  const parsed = parseForm(statusSchema, form);
  if (parsed.error) return parsed.error;
  const { id, status, note } = parsed.data;
  if (status === "CANCELLED" && !note) return { ok: false, message: "Add a reason for cancelling.", errors: { note: "Reason required" } };

  try {
    const res = await db.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      if (!NEXT[order.status].includes(status)) throw new Error(`Can't change a ${ORDER_STATUS[order.status].label.toLowerCase()} order to ${ORDER_STATUS[status].label.toLowerCase()}.`);
      // Optimistic guard: status must still be what we read.
      const upd = await tx.order.updateMany({
        where: { id, status: order.status },
        data: {
          status,
          ...(status === "COMPLETED" ? { completedAt: new Date() } : {}),
          ...(status === "CANCELLED" ? { cancelledAt: new Date(), cancelReason: note } : {}),
        },
      });
      if (upd.count !== 1) throw new Error("This order was just updated by someone else — refresh and try again.");
      await tx.orderStatusEvent.create({ data: { orderId: id, status, note, byUserId: user.id } });
      let stock = { deducted: false, lines: 0 };
      if (status === "COMPLETED") stock = await deductStockForOrder(tx, id, user.id);
      await audit(tx, { userId: user.id, action: "status", entity: "Order", entityId: id, summary: `marked order #${order.number} ${ORDER_STATUS[status].label.toLowerCase()}`, before: { status: order.status }, after: { status, note } });
      return { number: order.number, stock };
    });
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return ok(`Order #${res.number} → ${ORDER_STATUS[status].label}${res.stock.deducted && res.stock.lines ? ` · stock updated for ${res.stock.lines} ingredient${res.stock.lines > 1 ? "s" : ""}` : ""}`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't update the order.");
  }
}

const paySchema = z.object({
  id: f.id(),
  paymentStatus: z.enum(["UNPAID", "PAID", "REFUNDED"]),
  paymentMethod: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]).optional()),
});

export async function setPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("orders");
  const parsed = parseForm(paySchema, form);
  if (parsed.error) return parsed.error;
  const { id, paymentStatus, paymentMethod } = parsed.data;
  if (paymentStatus === "PAID" && !paymentMethod) return { ok: false, message: "Choose how it was paid.", errors: { paymentMethod: "Required" } };
  const before = await db.order.findUnique({ where: { id } });
  if (!before) return fail("Order not found.");
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id }, data: { paymentStatus, paymentMethod: paymentMethod ?? before.paymentMethod, paidAt: paymentStatus === "PAID" ? new Date() : before.paidAt } });
    await audit(tx, { userId: user.id, action: "payment", entity: "Order", entityId: id, summary: `set payment of order #${before.number} to ${paymentStatus.toLowerCase()}${paymentMethod ? ` (${paymentMethod.toLowerCase()})` : ""}`, before: { paymentStatus: before.paymentStatus, paymentMethod: before.paymentMethod }, after: { paymentStatus, paymentMethod } });
  });
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  return ok("Payment updated.");
}

const counterSchema = z.object({
  cart: z.string().max(10000),
  type: z.enum(["DINE_IN", "TAKEAWAY", "DELIVERY"]),
  customerName: f.optStr(80),
  customerPhone: f.optPhone(),
  deliveryAddress: f.optStr(300),
  notes: f.optStr(300),
  discount: f.optMoney(),
  completeNow: f.bool(),
  paymentMethod: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]).optional()),
});
const lines = z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(200) })).min(1, "Add at least one item").max(80);

export async function createCounterOrderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("orders");
  const parsed = parseForm(counterSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  let items: z.infer<typeof lines>;
  try {
    items = lines.parse(JSON.parse(d.cart));
  } catch {
    return fail("Add at least one item.");
  }
  if (d.completeNow && !d.paymentMethod) return { ok: false, message: "Choose the payment method.", errors: { paymentMethod: "Required when completing now" } };

  const dishes = await db.menuItem.findMany({ where: { id: { in: items.map((i) => i.id) } } });
  if (dishes.length !== new Set(items.map((i) => i.id)).size) return fail("An item is no longer on the menu.");
  const off = dishes.filter((x) => x.availability !== "AVAILABLE");
  if (off.length) return fail(`${off.map((x) => x.name).join(", ")} marked unavailable — switch it back on in Menu first.`);
  const rows = items.map((i) => {
    const dish = dishes.find((x) => x.id === i.id)!;
    const unit = toNum(dish.price);
    return { menuItemId: dish.id, name: dish.name, unitPrice: unit, quantity: i.qty, lineTotal: unit * i.qty };
  });
  const subtotal = rows.reduce((s, r) => s + r.lineTotal, 0);
  const discount = Math.min(d.discount ?? 0, subtotal);

  const order = await db.$transaction(async (tx) => {
    const o = await tx.order.create({
      data: {
        customerName: d.customerName ?? "Walk-in customer",
        customerPhone: d.customerPhone ?? "",
        deliveryAddress: d.type === "DELIVERY" ? d.deliveryAddress : null,
        type: d.type,
        source: "COUNTER",
        status: d.completeNow ? "COMPLETED" : "CONFIRMED",
        completedAt: d.completeNow ? new Date() : null,
        paymentStatus: d.completeNow ? "PAID" : "UNPAID",
        paymentMethod: d.paymentMethod ?? null,
        paidAt: d.completeNow ? new Date() : null,
        notes: d.notes,
        subtotal,
        discount,
        total: subtotal - discount,
        items: { create: rows },
        statusEvents: { create: { status: d.completeNow ? "COMPLETED" : "CONFIRMED", note: "Counter order", byUserId: user.id } },
      },
    });
    if (d.completeNow) await deductStockForOrder(tx, o.id, user.id);
    await audit(tx, { userId: user.id, action: "create", entity: "Order", entityId: o.id, summary: `created counter order #${o.number} (₹${subtotal - discount})` });
    return o;
  });
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${order.id}`);
}
