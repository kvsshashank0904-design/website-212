/**
 * Integration tests against a real PostgreSQL database.
 * Run with: npm run test:integration  (uses TEST_DATABASE_URL; refuses any database not named *_test)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma, PrismaClient } from "@prisma/client";

const url = process.env.TEST_DATABASE_URL ?? "";
if (!/\/[\w-]*_test(\?|$)/.test(url)) throw new Error("Set TEST_DATABASE_URL to a database whose name ends in _test. These tests delete data.");
process.env.DATABASE_URL = url;

let db: PrismaClient;
let inv: typeof import("@/lib/inventory");
let orders: typeof import("@/lib/orders");
let purchasing: typeof import("@/lib/purchasing");
let mess: typeof import("@/lib/mess");

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const num = (v: Prisma.Decimal | number | null | undefined) => Number(v ?? 0);

beforeAll(async () => {
  ({ db } = await import("@/lib/db"));
  inv = await import("@/lib/inventory");
  orders = await import("@/lib/orders");
  purchasing = await import("@/lib/purchasing");
  mess = await import("@/lib/mess");
  // Clean slate (child tables first).
  await db.$executeRawUnsafe(`TRUNCATE "InventoryBatch","InventoryMovement","PurchaseOrderItem","PurchaseOrder","RecipeLine","OrderStatusEvent","OrderItem","Order","MenuItem","MenuCategory","InventoryItem","Supplier","MessPayment","MessSubscription","MessMember","MessPlan","PgPayment","PgResident","PgApplication","PgBed","PgRoom","Attendance","AttendanceCorrection","Worker","Expense","ExpenseCategory" CASCADE`);
});

afterAll(async () => {
  await db?.$disconnect();
});

async function dishWithRecipe(perPlate: number, stock: number) {
  const item = await db.inventoryItem.create({ data: { name: `Rice ${Math.random()}`, category: "Grains", unit: "kg", costPerUnit: 50 } });
  await db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "PURCHASE", delta: stock, unitCost: 50 }));
  const cat = await db.menuCategory.upsert({ where: { slug: "meals" }, update: {}, create: { name: "Meals", slug: "meals" } });
  const dish = await db.menuItem.create({ data: { name: `Meals ${Math.random()}`, slug: `meals-${Math.random().toString(36).slice(2)}`, price: 100, categoryId: cat.id } });
  await db.recipeLine.create({ data: { menuItemId: dish.id, inventoryItemId: item.id, quantity: perPlate } });
  return { item, dish };
}

async function order(dishId: string, qty: number, status: "PENDING" | "CONFIRMED" = "CONFIRMED") {
  return db.order.create({
    data: { customerName: "Test", customerPhone: "9999999999", subtotal: 100 * qty, total: 100 * qty, status, items: { create: [{ menuItemId: dishId, name: "Meals", unitPrice: 100, quantity: qty, lineTotal: 100 * qty }] } },
  });
}

const stockOf = async (id: string) => num((await db.inventoryItem.findUniqueOrThrow({ where: { id } })).quantity);

describe("orders × inventory", () => {
  it("deducts recipe stock once when the order reaches the configured stage, never twice", async () => {
    const { item, dish } = await dishWithRecipe(0.25, 10);
    const o = await order(dish.id, 4);
    await db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "PREPARING", userId: null, stage: "PREPARING" }));
    expect(await stockOf(item.id)).toBe(9);
    // Moving further and calling the deduction again must not deduct again.
    await db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "READY", userId: null, stage: "PREPARING" }));
    await db.$transaction((tx) => inv.deductStockForOrder(tx, o.id, null));
    expect(await stockOf(item.id)).toBe(9);
  });

  it("does not deduct before the stage (stage = COMPLETED)", async () => {
    const { item, dish } = await dishWithRecipe(1, 10);
    const o = await order(dish.id, 2);
    await db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "PREPARING", userId: null, stage: "COMPLETED" }));
    expect(await stockOf(item.id)).toBe(10);
  });

  it("puts stock back exactly once when a cancelled order is restocked", async () => {
    const { item, dish } = await dishWithRecipe(0.5, 10);
    const o = await order(dish.id, 2);
    await db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "PREPARING", userId: null, stage: "PREPARING" }));
    expect(await stockOf(item.id)).toBe(9);
    await db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "CANCELLED", userId: null, stage: "PREPARING", restock: true, note: "customer left" }));
    expect(await stockOf(item.id)).toBe(10);
    await db.$transaction((tx) => inv.reverseStockForOrder(tx, o.id, null));
    expect(await stockOf(item.id)).toBe(10);
    const types = (await db.inventoryMovement.findMany({ where: { orderId: o.id } })).map((m) => m.type).sort();
    expect(types).toEqual(["CONSUMPTION", "REVERSAL"]);
  });

  it("rejects backwards / invalid transitions", async () => {
    const { dish } = await dishWithRecipe(0.1, 5);
    const o = await order(dish.id, 1);
    await expect(db.$transaction((tx) => orders.transitionOrder(tx, { orderId: o.id, to: "PENDING", userId: null, stage: "PREPARING" }))).rejects.toThrow();
  });

  it("caps cumulative refunds at the order total", async () => {
    const { dish } = await dishWithRecipe(0.1, 5);
    const o = await order(dish.id, 2);
    await db.order.update({ where: { id: o.id }, data: { paymentStatus: "PAID", paidAt: new Date() } });
    await db.$transaction((tx) => orders.refundOrder(tx, { orderId: o.id, amount: 150, reason: "cold food", userId: null }));
    await expect(db.$transaction((tx) => orders.refundOrder(tx, { orderId: o.id, amount: 100, reason: "again", userId: null }))).rejects.toThrow();
    await db.$transaction((tx) => orders.refundOrder(tx, { orderId: o.id, amount: 50, reason: "rest", userId: null }));
    const after = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(num(after.refundAmount)).toBe(200);
    expect(after.paymentStatus).toBe("REFUNDED");
  });

  it("refuses to take stock below zero for manual usage", async () => {
    const item = await db.inventoryItem.create({ data: { name: `Oil ${Math.random()}`, category: "Oil", unit: "L" } });
    await db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "PURCHASE", delta: 2, unitCost: 150 }));
    await expect(db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "CONSUMPTION", delta: -3 }))).rejects.toThrow(/not enough/i);
  });
});

describe("purchase orders", () => {
  it("receiving adds stock with an expiry batch, records the expense, and can't be received twice", async () => {
    const item = await db.inventoryItem.create({ data: { name: `Milk ${Math.random()}`, category: "Dairy", unit: "L", costPerUnit: 50 } });
    const po = await db.purchaseOrder.create({ data: { status: "ORDERED", total: 300, lines: { create: [{ itemId: item.id, quantity: 6, unitCost: 50 }] } }, include: { lines: true } });
    const opts = { userId: null, receivedOn: day("2026-12-18"), recordExpense: true, paymentMethod: "CASH" as const, invoiceNumber: "INV-1", invoiceFileId: null };
    const res = await db.$transaction((tx) => purchasing.receivePurchaseOrder(tx, po.id, [{ lineId: po.lines[0].id, receivedQty: 5, unitCost: 52, expiryDate: day("2026-12-21") }], opts));
    expect(res.total).toBe(260);
    expect(await stockOf(item.id)).toBe(5);
    const batch = await db.inventoryBatch.findFirstOrThrow({ where: { itemId: item.id } });
    expect(num(batch.remaining)).toBe(5);
    expect(batch.expiryDate?.toISOString().slice(0, 10)).toBe("2026-12-21");
    expect(res.expenseId).toBeTruthy();
    await expect(db.$transaction((tx) => purchasing.receivePurchaseOrder(tx, po.id, [], opts))).rejects.toThrow(/already received/i);
    expect(await stockOf(item.id)).toBe(5);
  });

  it("uses earliest-expiring batches first", async () => {
    const item = await db.inventoryItem.create({ data: { name: `Curd ${Math.random()}`, category: "Dairy", unit: "kg" } });
    await db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "PURCHASE", delta: 3, unitCost: 60, batch: { expiryDate: day("2026-12-25"), receivedOn: day("2026-12-18") } }));
    await db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "PURCHASE", delta: 3, unitCost: 60, batch: { expiryDate: day("2026-12-20"), receivedOn: day("2026-12-18") } }));
    await db.$transaction((tx) => inv.applyMovement(tx, { itemId: item.id, type: "CONSUMPTION", delta: -4 }));
    const b = await db.inventoryBatch.findMany({ where: { itemId: item.id }, orderBy: { expiryDate: "asc" } });
    expect(b.map((x) => num(x.remaining))).toEqual([0, 2]);
  });
});

describe("PG capacity", () => {
  it("a bed can hold only one active resident (database-enforced)", async () => {
    const room = await db.pgRoom.create({ data: { number: `T${Math.floor(Math.random() * 1e6)}`, type: "single", monthlyRate: 5000, beds: { create: [{ label: "A" }] } }, include: { beds: true } });
    const bed = room.beds[0];
    await db.pgResident.create({ data: { name: "First", phone: "9000000001", bedId: bed.id, joinedOn: day("2026-12-01"), rent: 5000 } });
    await expect(db.pgResident.create({ data: { name: "Second", phone: "9000000002", bedId: bed.id, joinedOn: day("2026-12-01"), rent: 5000 } })).rejects.toThrow();
    // A former resident doesn't block the bed.
    await db.pgResident.updateMany({ where: { bedId: bed.id }, data: { status: "LEFT", bedId: null } });
    await db.pgResident.create({ data: { name: "Third", phone: "9000000003", bedId: bed.id, joinedOn: day("2026-12-10"), rent: 5000 } });
  });
});

describe("attendance", () => {
  it("one record per person per day (database-enforced)", async () => {
    const w = await db.worker.create({ data: { name: "Cook", role: "Cook", wageType: "MONTHLY", wageRate: 15000 } });
    await db.attendance.create({ data: { workerId: w.id, date: day("2026-12-18"), status: "PRESENT" } });
    await expect(db.attendance.create({ data: { workerId: w.id, date: day("2026-12-18"), status: "ABSENT" } })).rejects.toThrow();
  });
});

describe("mess subscriptions", () => {
  it("partial payments and refunds update the pending balance; amounts must be positive", async () => {
    const plan = await db.messPlan.create({ data: { name: `Monthly ${Math.random()}`, meals: ["LUNCH", "DINNER"], price: 3000, durationDays: 30 } });
    const member = await db.messMember.create({ data: { name: "Student", phone: "9888888888", monthlyFee: 3000, joinedOn: day("2026-12-18") } });
    const sub = await db.$transaction((tx) => mess.createSubscription(tx, { memberId: member.id, planId: plan.id, planName: plan.name, durationDays: 30, startDate: "2026-12-18", totalFee: 3000, status: "ACTIVE", source: "ADMIN" }));
    expect(sub.endDate.toISOString().slice(0, 10)).toBe("2027-01-16");
    expect(sub.code).toMatch(/^MS-[A-Z0-9]{8}$/);
    for (const [type, amount] of [["PAYMENT", 1000], ["PAYMENT", 1500], ["REFUND", 200]] as const) {
      await db.messPayment.create({ data: { memberId: member.id, subscriptionId: sub.id, type, amount, paidOn: day("2026-12-18") } });
    }
    const full = await db.messSubscription.findUniqueOrThrow({ where: { id: sub.id }, include: { payments: true } });
    expect(mess.describe(full, "2026-12-20")).toMatchObject({ paid: 2500, refunded: 200, net: 2300, pending: 700, effective: "ACTIVE" });
    expect(mess.describe(full, "2027-01-17").effective).toBe("EXPIRED");
    await expect(db.messPayment.create({ data: { memberId: member.id, subscriptionId: sub.id, amount: -5, paidOn: day("2026-12-18") } })).rejects.toThrow();
    const m = await db.messMember.findUniqueOrThrow({ where: { id: member.id } });
    expect(m.renewalDate?.toISOString().slice(0, 10)).toBe("2027-01-17");
  });
});
