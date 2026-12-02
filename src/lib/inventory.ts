import "server-only";
import { Prisma, type MovementType } from "@prisma/client";
import { toNum } from "./format";

type Tx = Prisma.TransactionClient;

/**
 * The ONLY way stock quantities change. Every change writes an InventoryMovement
 * row with the signed delta and the resulting balance, so history always explains
 * the current quantity.
 *
 * - PURCHASE updates cost per unit using a weighted average.
 * - Manual movements may not drive stock below zero.
 * - Order consumption may (it records what was actually cooked); negative stock
 *   then shows up as an alert so the owner can correct the count.
 */
export async function applyMovement(
  tx: Tx,
  args: {
    itemId: string;
    type: MovementType;
    delta: number; // signed
    unitCost?: number | null;
    note?: string | null;
    orderId?: string | null;
    expenseId?: string | null;
    userId?: string | null;
    allowNegative?: boolean;
  },
) {
  if (!Number.isFinite(args.delta) || args.delta === 0) throw new Error("Quantity must be a non-zero number.");
  const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: args.itemId } });
  const oldQty = toNum(item.quantity);
  const newQty = Math.round((oldQty + args.delta) * 1000) / 1000;
  if (newQty < 0 && !args.allowNegative) {
    throw new Error(`Not enough ${item.name} in stock (have ${oldQty} ${item.unit}).`);
  }

  let costPerUnit = toNum(item.costPerUnit);
  if (args.type === "PURCHASE" && args.unitCost != null && args.delta > 0) {
    const base = Math.max(oldQty, 0);
    costPerUnit = base + args.delta > 0 ? (base * costPerUnit + args.delta * args.unitCost) / (base + args.delta) : args.unitCost;
    costPerUnit = Math.round(costPerUnit * 100) / 100;
  }

  // Conditional update guards against concurrent writers changing the row in between.
  const res = await tx.inventoryItem.updateMany({
    where: { id: item.id, quantity: item.quantity },
    data: { quantity: newQty, costPerUnit },
  });
  if (res.count !== 1) throw new Error("Stock changed while saving — please try again.");

  return tx.inventoryMovement.create({
    data: {
      itemId: item.id,
      type: args.type,
      quantity: args.delta,
      balanceAfter: newQty,
      unitCost: args.unitCost ?? item.costPerUnit,
      note: args.note ?? null,
      orderId: args.orderId ?? null,
      expenseId: args.expenseId ?? null,
      createdById: args.userId ?? null,
    },
  });
}

/**
 * Deduct ingredients for a completed order, exactly once.
 * The `inventoryDeductedAt IS NULL` conditional update is the idempotency guard:
 * if two requests complete the same order at the same moment, only one wins.
 */
export async function deductStockForOrder(tx: Tx, orderId: string, userId: string | null) {
  const claimed = await tx.order.updateMany({
    where: { id: orderId, inventoryDeductedAt: null },
    data: { inventoryDeductedAt: new Date() },
  });
  if (claimed.count === 0) return { deducted: false, lines: 0 };

  const items = await tx.orderItem.findMany({
    where: { orderId, menuItemId: { not: null } },
    select: { quantity: true, menuItem: { select: { recipe: { select: { inventoryItemId: true, quantity: true } } } } },
  });
  const totals = new Map<string, number>();
  for (const it of items) {
    for (const line of it.menuItem?.recipe ?? []) {
      totals.set(line.inventoryItemId, (totals.get(line.inventoryItemId) ?? 0) + toNum(line.quantity) * it.quantity);
    }
  }
  for (const [itemId, used] of totals) {
    if (used <= 0) continue;
    await applyMovement(tx, {
      itemId,
      type: "CONSUMPTION",
      delta: -Math.round(used * 1000) / 1000,
      orderId,
      userId,
      note: "Auto: order completed",
      allowNegative: true,
    });
  }
  return { deducted: true, lines: totals.size };
}
