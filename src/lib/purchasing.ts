import { Prisma, type PaymentMethod } from "@prisma/client";
import { applyMovement } from "./inventory";
import { toNum } from "./format";

type Tx = Prisma.TransactionClient;

export type ReceiveLine = { lineId: string; receivedQty: number; unitCost: number; expiryDate: Date | null };

/**
 * Mark a purchase order as received and put the goods into stock — exactly once.
 * The status claim (DRAFT/ORDERED → RECEIVED) is the guard against double receipt.
 * Creates one PURCHASE movement (+ batch with expiry) per line and, optionally,
 * one expense for the invoice total.
 */
export async function receivePurchaseOrder(
  tx: Tx,
  poId: string,
  lines: ReceiveLine[],
  opts: { userId: string | null; receivedOn: Date; recordExpense: boolean; paymentMethod: PaymentMethod; invoiceNumber: string | null; invoiceFileId: string | null },
) {
  const claimed = await tx.purchaseOrder.updateMany({
    where: { id: poId, status: { in: ["DRAFT", "ORDERED"] } },
    data: { status: "RECEIVED", receivedOn: opts.receivedOn, invoiceNumber: opts.invoiceNumber, ...(opts.invoiceFileId ? { invoiceFileId: opts.invoiceFileId } : {}) },
  });
  if (claimed.count !== 1) throw new Error("This purchase order was already received or cancelled.");

  const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: poId }, include: { lines: { include: { item: true } }, supplier: true } });
  let total = 0;
  for (const line of po.lines) {
    const r = lines.find((l) => l.lineId === line.id);
    const qty = Math.round((r?.receivedQty ?? toNum(line.quantity)) * 1000) / 1000;
    const cost = r?.unitCost ?? toNum(line.unitCost);
    await tx.purchaseOrderItem.update({ where: { id: line.id }, data: { receivedQty: qty, unitCost: cost, expiryDate: r?.expiryDate ?? line.expiryDate } });
    if (qty <= 0) continue;
    total += qty * cost;
    await applyMovement(tx, {
      itemId: line.itemId,
      type: "PURCHASE",
      delta: qty,
      unitCost: cost,
      purchaseOrderId: po.id,
      userId: opts.userId,
      note: `PO #${po.number}${po.supplier ? ` · ${po.supplier.name}` : ""}`,
      batch: { code: opts.invoiceNumber, expiryDate: r?.expiryDate ?? line.expiryDate ?? null, receivedOn: opts.receivedOn },
    });
  }
  total = Math.round(total * 100) / 100;

  let expenseId: string | null = null;
  if (opts.recordExpense && total > 0) {
    const cat = await tx.expenseCategory.upsert({ where: { name: "Inventory purchases" }, update: {}, create: { name: "Inventory purchases", color: "#b45f2a" } });
    const exp = await tx.expense.create({
      data: {
        title: `Purchase order #${po.number}${po.supplier ? ` — ${po.supplier.name}` : ""}`,
        categoryId: cat.id,
        amount: total,
        date: opts.receivedOn,
        paymentMethod: opts.paymentMethod,
        unit: "RESTAURANT",
        reference: opts.invoiceNumber,
        receiptKey: opts.invoiceFileId,
        createdById: opts.userId,
      },
    });
    expenseId = exp.id;
  }
  await tx.purchaseOrder.update({ where: { id: po.id }, data: { total, expenseId } });
  return { number: po.number, total, expenseId };
}
