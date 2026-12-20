import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { addDays, dateOnly, istRange, toNum } from "./format";

/*
 * Definitions (shown to the owner on the Finance page):
 *  - Restaurant sales: total of orders with status COMPLETED, dated by completion time,
 *    minus any refunds given on those orders.
 *  - Mess income: mess fee payments recorded (by payment date) minus mess refunds.
 *  - PG income: rent + other PG charges recorded (by payment date). Security deposits
 *    are NOT income (they are owed back) and are excluded.
 *  - Operating expenses: all recorded expenses (soft-deleted ones excluded).
 *  - Estimated operating profit = total recorded income − recorded operating expenses.
 *    It is an estimate: it only knows what has been entered, and is not "net profit"
 *    (taxes, depreciation, owner drawings etc. are not modelled).
 *  - Estimated food cost (COGS): ingredient value deducted for completed orders,
 *    available only for dishes that have a recipe set up. Informational; it is not
 *    subtracted again from profit because ingredient purchases are already expenses.
 */

export type Totals = {
  restaurant: number;
  mess: number;
  pg: number;
  income: number;
  expenses: number;
  profit: number;
  orders: number;
  cogs: number;
};

export async function totalsForRange(fromIso: string, toIso: string): Promise<Totals> {
  const [start, end] = istRange(fromIso, toIso);
  const [orders, mess, pg, exp, cogsRows] = await Promise.all([
    db.order.aggregate({ where: { status: "COMPLETED", completedAt: { gte: start, lt: end } }, _sum: { total: true, refundAmount: true }, _count: true }),
    db.messPayment.groupBy({ by: ["type"], where: { paidOn: { gte: dateOnly(fromIso), lte: dateOnly(toIso) } }, _sum: { amount: true } }),
    db.pgPayment.aggregate({ where: { paidOn: { gte: dateOnly(fromIso), lte: dateOnly(toIso) }, type: { in: ["RENT", "OTHER"] } }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { deletedAt: null, date: { gte: dateOnly(fromIso), lte: dateOnly(toIso) } }, _sum: { amount: true } }),
    db.$queryRaw<{ cogs: Prisma.Decimal | null }[]>`
      SELECT SUM(-m."quantity" * COALESCE(m."unitCost", 0)) AS cogs
      FROM "InventoryMovement" m
      WHERE m."type" = 'CONSUMPTION' AND m."orderId" IS NOT NULL
        AND m."createdAt" >= ${start} AND m."createdAt" < ${end}`,
  ]);
  const restaurant = toNum(orders._sum.total) - toNum(orders._sum.refundAmount);
  const m = toNum(mess.find((x) => x.type === "PAYMENT")?._sum.amount) - toNum(mess.find((x) => x.type === "REFUND")?._sum.amount);
  const p = toNum(pg._sum.amount);
  const income = restaurant + m + p;
  const expenses = toNum(exp._sum.amount);
  return {
    restaurant,
    mess: m,
    pg: p,
    income,
    expenses,
    profit: income - expenses,
    orders: orders._count,
    cogs: toNum(cogsRows[0]?.cogs),
  };
}

export type DayPoint = { date: string; restaurant: number; mess: number; pg: number; income: number; expenses: number; profit: number };

/** Per-day series between two IST dates (inclusive). Days with no data are zero-filled. */
export async function dailySeries(fromIso: string, toIso: string): Promise<DayPoint[]> {
  const [start, end] = istRange(fromIso, toIso);
  const [sales, mess, pg, exp] = await Promise.all([
    db.$queryRaw<{ d: Date; v: Prisma.Decimal }[]>`
      SELECT date_trunc('day', "completedAt" AT TIME ZONE 'Asia/Kolkata')::date AS d, SUM("total" - COALESCE("refundAmount", 0)) AS v
      FROM "Order" WHERE "status" = 'COMPLETED' AND "completedAt" >= ${start} AND "completedAt" < ${end}
      GROUP BY 1`,
    db.$queryRaw<{ d: Date; v: Prisma.Decimal }[]>`
      SELECT "paidOn" AS d, SUM(CASE WHEN "type" = 'REFUND' THEN -"amount" ELSE "amount" END) AS v FROM "MessPayment"
      WHERE "paidOn" BETWEEN ${dateOnly(fromIso)} AND ${dateOnly(toIso)} GROUP BY 1`,
    db.$queryRaw<{ d: Date; v: Prisma.Decimal }[]>`
      SELECT "paidOn" AS d, SUM("amount") AS v FROM "PgPayment"
      WHERE "type" IN ('RENT','OTHER') AND "paidOn" BETWEEN ${dateOnly(fromIso)} AND ${dateOnly(toIso)} GROUP BY 1`,
    db.$queryRaw<{ d: Date; v: Prisma.Decimal }[]>`
      SELECT "date" AS d, SUM("amount") AS v FROM "Expense"
      WHERE "deletedAt" IS NULL AND "date" BETWEEN ${dateOnly(fromIso)} AND ${dateOnly(toIso)} GROUP BY 1`,
  ]);
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const toMap = (rows: { d: Date; v: Prisma.Decimal }[]) => new Map(rows.map((r) => [key(r.d), toNum(r.v)]));
  const [s, m, p, e] = [toMap(sales), toMap(mess), toMap(pg), toMap(exp)];
  const out: DayPoint[] = [];
  for (let d = fromIso; d <= toIso; d = addDays(d, 1)) {
    const restaurant = s.get(d) ?? 0;
    const me = m.get(d) ?? 0;
    const pp = p.get(d) ?? 0;
    const ex = e.get(d) ?? 0;
    const income = restaurant + me + pp;
    out.push({ date: d, restaurant, mess: me, pg: pp, income, expenses: ex, profit: income - ex });
  }
  return out;
}

/** Monthly totals for the last N months ending with the month of `endIso`. */
export async function monthlySeries(endIso: string, months = 6) {
  const end = dateOnly(`${endIso.slice(0, 7)}-01`);
  const start = new Date(end);
  start.setUTCMonth(start.getUTCMonth() - (months - 1));
  const startIso = start.toISOString().slice(0, 10);
  const days = await dailySeries(startIso, endIso);
  const map = new Map<string, { month: string; income: number; expenses: number; profit: number; restaurant: number; mess: number; pg: number }>();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    const cur = map.get(k) ?? { month: k, income: 0, expenses: 0, profit: 0, restaurant: 0, mess: 0, pg: 0 };
    cur.income += d.income;
    cur.expenses += d.expenses;
    cur.profit += d.profit;
    cur.restaurant += d.restaurant;
    cur.mess += d.mess;
    cur.pg += d.pg;
    map.set(k, cur);
  }
  return [...map.values()];
}

export async function expensesByCategory(fromIso: string, toIso: string) {
  const rows = await db.expense.groupBy({
    by: ["categoryId"],
    where: { deletedAt: null, date: { gte: dateOnly(fromIso), lte: dateOnly(toIso) } },
    _sum: { amount: true },
  });
  const cats = await db.expenseCategory.findMany({ where: { id: { in: rows.map((r) => r.categoryId) } } });
  return rows
    .map((r) => {
      const c = cats.find((x) => x.id === r.categoryId);
      return { name: c?.name ?? "Other", color: c?.color ?? null, value: toNum(r._sum.amount) };
    })
    .sort((a, b) => b.value - a.value);
}

export async function inventoryValue() {
  const rows = await db.$queryRaw<{ v: Prisma.Decimal | null }[]>`
    SELECT SUM(GREATEST("quantity", 0) * "costPerUnit") AS v FROM "InventoryItem" WHERE "isActive" = true`;
  return toNum(rows[0]?.v);
}
