import { Prisma, type OrderStatus } from "@prisma/client";
import { canTransition, reachesStage, type DeductStage } from "./order-rules";
import { deductStockForOrder, reverseStockForOrder } from "./inventory";
import { toNum } from "./format";

type Tx = Prisma.TransactionClient;

/**
 * Move an order to a new status inside a transaction.
 * - Stock is deducted (once) when the order reaches the configured stage.
 * - On cancellation, stock is put back (once) only if `restock` is true —
 *   i.e. the owner confirms the food wasn't cooked.
 * - The optimistic `status` guard means two people can't apply conflicting changes.
 */
export async function transitionOrder(
  tx: Tx,
  args: { orderId: string; to: OrderStatus; userId: string | null; note?: string | null; stage: DeductStage; restock?: boolean },
) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
  if (!canTransition(order.status, args.to)) throw new Error(`An order that is ${order.status.toLowerCase()} can't be moved to ${args.to.toLowerCase()}.`);
  const now = new Date();
  const upd = await tx.order.updateMany({
    where: { id: order.id, status: order.status },
    data: {
      status: args.to,
      ...(args.to === "COMPLETED" ? { completedAt: now } : {}),
      ...(args.to === "CANCELLED" ? { cancelledAt: now, cancelReason: args.note ?? null } : {}),
    },
  });
  if (upd.count !== 1) throw new Error("This order was just updated by someone else — refresh and try again.");
  await tx.orderStatusEvent.create({ data: { orderId: order.id, status: args.to, note: args.note ?? null, byUserId: args.userId } });

  let stock: { deducted?: boolean; reversed?: boolean; lines: number } = { lines: 0 };
  if (args.to === "CANCELLED") {
    if (args.restock) stock = await reverseStockForOrder(tx, order.id, args.userId);
  } else if (reachesStage(args.to, args.stage)) {
    stock = await deductStockForOrder(tx, order.id, args.userId);
  }
  return { number: order.number, from: order.status, stock };
}

/** Record a (partial or full) refund. Cumulative refunds can't exceed the order total. */
export async function refundOrder(tx: Tx, args: { orderId: string; amount: number; reason: string; userId: string | null }) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: args.orderId } });
  if (o.paymentStatus === "UNPAID") throw new Error("Nothing to refund — this order hasn't been paid.");
  const already = toNum(o.refundAmount);
  const total = toNum(o.total);
  const next = Math.round((already + args.amount) * 100) / 100;
  if (args.amount <= 0) throw new Error("Refund amount must be more than 0.");
  if (next > total + 0.001) throw new Error(`Refunds can't exceed the order total (₹${total}; already refunded ₹${already}).`);
  await tx.order.update({
    where: { id: o.id },
    data: { refundAmount: next, refundReason: args.reason, refundedAt: new Date(), paymentStatus: next >= total ? "REFUNDED" : o.paymentStatus },
  });
  return { number: o.number, refunded: next, full: next >= total };
}
