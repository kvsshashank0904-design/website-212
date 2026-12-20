"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { toNum } from "@/lib/format";
import { ORDER_STATUS } from "@/lib/labels";
import { refundOrder, transitionOrder } from "@/lib/orders";
import { deductStockForOrder } from "@/lib/inventory";
import { computeTotals } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

const refresh = (id?: string) => {
  revalidatePath("/admin/orders");
  revalidatePath("/admin/kitchen");
  revalidatePath("/admin");
  if (id) revalidatePath(`/admin/orders/${id}`);
};

const STATUSES = ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED"] as const;
const statusSchema = z.object({ id: f.id(), status: z.enum(STATUSES), note: f.optStr(300), restock: f.bool() });

export async function setOrderStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("orders");
  const parsed = parseForm(statusSchema, form);
  if (parsed.error) return parsed.error;
  const { id, status, note, restock } = parsed.data;
  if (status === "CANCELLED" && !note) return { ok: false, message: "Add a reason for cancelling.", errors: { note: "Reason required" } };
  const s = await getSettings();
  try {
    const res = await db.$transaction(async (tx) => {
      const r = await transitionOrder(tx, { orderId: id, to: status, userId: user.id, note, stage: s.stockDeductStage, restock });
      await audit(tx, {
        userId: user.id,
        action: "status",
        entity: "Order",
        entityId: id,
        summary: `marked order #${r.number} ${ORDER_STATUS[status].label.toLowerCase()}${r.stock.reversed ? " (stock put back)" : ""}`,
        before: { status: r.from },
        after: { status, note, restock: status === "CANCELLED" ? restock : undefined },
      });
      return r;
    });
    refresh(id);
    const stockMsg = res.stock.deducted && res.stock.lines ? ` · ${res.stock.lines} ingredient${res.stock.lines > 1 ? "s" : ""} taken from stock` : res.stock.reversed && res.stock.lines ? ` · ${res.stock.lines} ingredient${res.stock.lines > 1 ? "s" : ""} put back in stock` : "";
    return ok(`Order #${res.number} → ${ORDER_STATUS[status].label}${stockMsg}`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't update the order.");
  }
}

const METHODS = ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"] as const;
const paySchema = z.object({
  id: f.id(),
  paymentStatus: z.enum(["UNPAID", "PAID"]),
  paymentMethod: z.preprocess((v) => (v === "" ? undefined : v), z.enum(METHODS).optional()),
  paymentRef: f.optStr(80),
});

export async function setPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("orders");
  const parsed = parseForm(paySchema, form);
  if (parsed.error) return parsed.error;
  const { id, paymentStatus, paymentMethod, paymentRef } = parsed.data;
  if (paymentStatus === "PAID" && !paymentMethod) return { ok: false, message: "Choose how it was paid.", errors: { paymentMethod: "Required" } };
  const before = await db.order.findUnique({ where: { id } });
  if (!before) return fail("Order not found.");
  if (before.paymentStatus === "REFUNDED") return fail("This order was refunded; its payment can't be changed.");
  if (paymentStatus === "UNPAID" && toNum(before.refundAmount) > 0) return fail("This order has a refund recorded; it can't be marked unpaid.");
  await db.$transaction(async (tx) => {
    await tx.order.update({
      where: { id },
      data: { paymentStatus, paymentMethod: paymentMethod ?? before.paymentMethod, paymentRef: paymentRef ?? before.paymentRef, paidAt: paymentStatus === "PAID" ? before.paidAt ?? new Date() : null },
    });
    await audit(tx, { userId: user.id, action: "payment", entity: "Order", entityId: id, summary: `set payment of order #${before.number} to ${paymentStatus.toLowerCase()}${paymentMethod ? ` (${paymentMethod.toLowerCase()})` : ""}`, before: { paymentStatus: before.paymentStatus, paymentMethod: before.paymentMethod }, after: { paymentStatus, paymentMethod, paymentRef } });
  });
  refresh(id);
  return ok("Payment updated.");
}

const refundSchema = z.object({ id: f.id(), amount: f.positiveMoney("Refund amount"), reason: f.str(300, "Reason") });

export async function refundOrderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin(); // money going out: owner only
  const parsed = parseForm(refundSchema, form);
  if (parsed.error) return parsed.error;
  try {
    const r = await db.$transaction(async (tx) => {
      const res = await refundOrder(tx, { orderId: parsed.data.id, amount: parsed.data.amount, reason: parsed.data.reason, userId: user.id });
      await audit(tx, { userId: user.id, action: "payment", entity: "Order", entityId: parsed.data.id, summary: `refunded ₹${parsed.data.amount} on order #${res.number}`, after: parsed.data });
      return res;
    });
    refresh(parsed.data.id);
    return ok(r.full ? `Order #${r.number} fully refunded.` : `Refund recorded (₹${r.refunded} refunded so far).`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't record the refund.");
  }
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
  paymentMethod: z.preprocess((v) => (v === "" ? undefined : v), z.enum(METHODS).optional()),
  paymentRef: f.optStr(80),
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
  const s = await getSettings();
  const t = computeTotals(rows.reduce((sum, r) => sum + r.lineTotal, 0), d.discount ?? 0, toNum(s.taxPercent), s.taxInclusive);

  let orderId = "";
  try {
    const order = await db.$transaction(async (tx) => {
      const o = await tx.order.create({
        data: {
          customerName: d.customerName ?? "Walk-in customer",
          customerPhone: d.customerPhone ?? "",
          deliveryAddress: d.type === "DELIVERY" ? d.deliveryAddress : null,
          type: d.type,
          source: "COUNTER",
          status: "CONFIRMED",
          paymentStatus: d.completeNow ? "PAID" : "UNPAID",
          paymentMethod: d.paymentMethod ?? null,
          paymentRef: d.paymentRef,
          paidAt: d.completeNow ? new Date() : null,
          notes: d.notes,
          subtotal: t.subtotal,
          discount: t.discount,
          taxPercent: t.taxPercent,
          taxAmount: t.taxAmount,
          taxInclusive: t.inclusive,
          total: t.total,
          items: { create: rows },
          statusEvents: { create: { status: "CONFIRMED", note: "Counter order", byUserId: user.id } },
        },
      });
      // Run the normal lifecycle so stock is handled by the same rules as every other order.
      if (d.completeNow) await transitionOrder(tx, { orderId: o.id, to: "COMPLETED", userId: user.id, note: "Served & paid at counter", stage: s.stockDeductStage });
      else if (s.stockDeductStage === "CONFIRMED") await deductStockForOrder(tx, o.id, user.id);
      await audit(tx, { userId: user.id, action: "create", entity: "Order", entityId: o.id, summary: `created counter order #${o.number} (₹${t.total})` });
      return o;
    });
    orderId = order.id;
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't create the order.");
  }
  refresh();
  redirect(`/admin/orders/${orderId}`);
}
