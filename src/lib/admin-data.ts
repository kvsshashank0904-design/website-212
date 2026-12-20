import "server-only";
import { db } from "./db";

export async function lowStockItems() {
  return db.$queryRaw<{ id: string; name: string; unit: string; quantity: number; minStock: number }[]>`
    SELECT "id", "name", "unit", "quantity"::float AS quantity, "minStock"::float AS "minStock"
    FROM "InventoryItem"
    WHERE "isActive" = true AND ("quantity" < 0 OR ("minStock" > 0 AND "quantity" <= "minStock"))
    ORDER BY ("quantity" / NULLIF("minStock", 0)) ASC NULLS FIRST, "name" ASC`;
}

export async function navBadges(isAdmin = true) {
  const [orders, bookings, messages, low, notifications, mess, pg] = await Promise.all([
    db.order.count({ where: { status: "PENDING" } }),
    db.booking.count({ where: { status: "PENDING" } }),
    db.contactMessage.count({ where: { isRead: false } }),
    lowStockItems(),
    db.notification.count({ where: { readAt: null, ...(isAdmin ? {} : { adminOnly: false }) } }),
    isAdmin ? db.messSubscription.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
    isAdmin ? db.pgApplication.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
  ]);
  return { orders, kitchen: orders, bookings, messages, lowStock: low.length, notifications, mess, pg };
}
