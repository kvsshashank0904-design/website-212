import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { forecast, depletionDate, RECENT_DAYS, type Forecast } from "./forecast";
import { addDays, daysAgo, isoDate, istDayRange, toNum, todayISO } from "./format";

export type ItemForecast = Forecast & {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  costPerUnit: number;
  supplierId: string | null;
  supplierName: string | null;
  updatedAt: Date;
  depletesOn: string | null;
  expiringSoon: number; // quantity in batches expiring within the alert window
  expiredQty: number;
};

/**
 * Forecast for every active item from the movement ledger.
 * Usage counts CONSUMPTION + WASTAGE, minus REVERSAL (cancelled orders), over the
 * configured rolling window. Days observed = days since the item was added (capped).
 */
export async function getInventoryForecast(settings: { consumptionWindowDays: number; stockAlertDays: number; reorderCoverDays: number; expiryAlertDays: number }, itemIds?: string[]) {
  const today = todayISO();
  const window = Math.max(3, settings.consumptionWindowDays);
  const [windowStart] = istDayRange(addDays(today, -(window - 1)));
  const [recentStart] = istDayRange(addDays(today, -(RECENT_DAYS - 1)));
  const expirySoon = new Date(`${addDays(today, settings.expiryAlertDays)}T00:00:00Z`);
  const todayDate = new Date(`${today}T00:00:00Z`);

  const where: Prisma.InventoryItemWhereInput = { isActive: true, ...(itemIds ? { id: { in: itemIds } } : {}) };
  const [items, usage, recent, batches] = await Promise.all([
    db.inventoryItem.findMany({ where, orderBy: [{ category: "asc" }, { name: "asc" }], include: { supplier: { select: { name: true } } } }),
    db.inventoryMovement.groupBy({ by: ["itemId"], where: { type: { in: ["CONSUMPTION", "WASTAGE", "REVERSAL"] }, createdAt: { gte: windowStart } }, _sum: { quantity: true } }),
    db.inventoryMovement.groupBy({ by: ["itemId"], where: { type: { in: ["CONSUMPTION", "WASTAGE", "REVERSAL"] }, createdAt: { gte: recentStart } }, _sum: { quantity: true } }),
    db.inventoryBatch.findMany({ where: { remaining: { gt: 0 }, expiryDate: { not: null, lte: expirySoon } }, select: { itemId: true, remaining: true, expiryDate: true } }),
  ]);
  const used = new Map(usage.map((u) => [u.itemId, -toNum(u._sum.quantity)]));
  const usedRecent = new Map(recent.map((u) => [u.itemId, -toNum(u._sum.quantity)]));

  return items.map((it): ItemForecast => {
    const trackedDays = Math.floor((Date.now() - it.createdAt.getTime()) / 86400_000) + 1;
    const f = forecast({
      quantity: toNum(it.quantity),
      minStock: toNum(it.minStock),
      usedInWindow: Math.max(0, used.get(it.id) ?? 0),
      usedRecent: Math.max(0, usedRecent.get(it.id) ?? 0),
      windowDays: window,
      trackedDays,
      alertDays: settings.stockAlertDays,
      coverDays: settings.reorderCoverDays,
    });
    const mine = batches.filter((b) => b.itemId === it.id);
    return {
      ...f,
      id: it.id,
      name: it.name,
      category: it.category,
      unit: it.unit,
      quantity: toNum(it.quantity),
      minStock: toNum(it.minStock),
      costPerUnit: toNum(it.costPerUnit),
      supplierId: it.supplierId,
      supplierName: it.supplier?.name ?? null,
      updatedAt: it.updatedAt,
      depletesOn: depletionDate(today, f.daysRemaining),
      expiringSoon: mine.filter((b) => b.expiryDate! >= todayDate).reduce((s, b) => s + toNum(b.remaining), 0),
      expiredQty: mine.filter((b) => b.expiryDate! < todayDate).reduce((s, b) => s + toNum(b.remaining), 0),
    };
  });
}

/** Daily usage series for one item (for the item page chart). */
export async function itemUsageSeries(itemId: string, days = 30) {
  const since = daysAgo(days);
  const rows = await db.$queryRaw<{ d: Date; used: Prisma.Decimal }[]>`
    SELECT date_trunc('day', "createdAt" AT TIME ZONE 'Asia/Kolkata')::date AS d, -SUM("quantity") AS used
    FROM "InventoryMovement"
    WHERE "itemId" = ${itemId} AND "type" IN ('CONSUMPTION','WASTAGE','REVERSAL') AND "createdAt" >= ${since}
    GROUP BY 1 ORDER BY 1`;
  const map = new Map(rows.map((r) => [isoDate(r.d), toNum(r.used)]));
  const out: { date: string; used: number }[] = [];
  const today = todayISO();
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    out.push({ date: d, used: Math.max(0, map.get(d) ?? 0) });
  }
  return out;
}
