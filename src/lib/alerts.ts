import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import { getInventoryForecast } from "./inventory-forecast";
import { addDays, dateOnly, isoDate, toNum, todayISO } from "./format";
import { describe } from "./mess";

export type Alert = { key: string; severity: "critical" | "warning" | "info"; title: string; body?: string; href: string; adminOnly: boolean };

/**
 * Live alerts computed from current data with the thresholds in Settings. They are not stored,
 * so they disappear by themselves once the underlying problem is fixed.
 */
export async function computeAlerts(isAdmin: boolean): Promise<Alert[]> {
  const s = await getSettings();
  const today = todayISO();
  const out: Alert[] = [];
  const pendingCutoff = new Date(Date.now() - s.orderPendingAlertMinutes * 60_000);

  const [stalled, unpaid, unmarked, activeWorkers] = await Promise.all([
    db.order.findMany({ where: { status: "PENDING", createdAt: { lt: pendingCutoff } }, select: { id: true, number: true }, take: 20 }),
    db.order.findMany({ where: { paymentStatus: "UNPAID", status: { in: ["SERVED", "COMPLETED"] } }, select: { id: true, number: true, total: true }, take: 50 }),
    db.attendance.count({ where: { date: dateOnly(today) } }),
    db.worker.count({ where: { isActive: true } }),
  ]);
  if (stalled.length)
    out.push({ key: "orders.stalled", severity: "critical", title: `${stalled.length} new order${stalled.length > 1 ? "s" : ""} waiting over ${s.orderPendingAlertMinutes} min`, body: stalled.map((o) => `#${o.number}`).join(", "), href: "/admin/orders?tab=active", adminOnly: false });
  if (unpaid.length)
    out.push({ key: "orders.unpaid", severity: "warning", title: `${unpaid.length} served/completed order${unpaid.length > 1 ? "s" : ""} not marked paid`, body: `₹${unpaid.reduce((t, o) => t + toNum(o.total), 0).toLocaleString("en-IN")} pending`, href: "/admin/payments?view=pending", adminOnly: false });
  if (activeWorkers && unmarked < activeWorkers && Number(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 13)) >= 11)
    out.push({ key: "attendance.unmarked", severity: "info", title: `Attendance not marked for ${activeWorkers - unmarked} staff today`, href: "/admin/attendance", adminOnly: false });

  if (!isAdmin) return out;

  const [inv, subs, pendingApps, overduePOs, residents] = await Promise.all([
    getInventoryForecast(s),
    db.messSubscription.findMany({ where: { status: { in: ["PENDING", "ACTIVE"] }, endDate: { gte: dateOnly(addDays(today, -30)) } }, include: { payments: { select: { type: true, amount: true } } } }),
    db.pgApplication.count({ where: { status: "PENDING" } }),
    db.purchaseOrder.count({ where: { status: "ORDERED", expectedOn: { lt: dateOnly(today) } } }),
    db.pgResident.findMany({ where: { status: "ACTIVE" }, select: { id: true, rent: true, joinedOn: true, payments: { where: { type: "RENT", forMonth: dateOnly(`${today.slice(0, 7)}-01`) }, select: { amount: true } } } }),
  ]);
  const out0 = inv.filter((i) => i.status === "OUT");
  const low = inv.filter((i) => i.status === "LOW");
  if (out0.length) out.push({ key: "stock.out", severity: "critical", title: `${out0.length} item${out0.length > 1 ? "s" : ""} out of stock`, body: out0.slice(0, 6).map((i) => i.name).join(", "), href: "/admin/inventory?tab=low", adminOnly: true });
  if (low.length) out.push({ key: "stock.low", severity: "warning", title: `${low.length} item${low.length > 1 ? "s" : ""} running low`, body: low.slice(0, 6).map((i) => `${i.name}${i.daysRemaining !== null ? ` (${Math.floor(i.daysRemaining)}d)` : ""}`).join(", "), href: "/admin/purchases/new", adminOnly: true });
  const exp = inv.filter((i) => i.expiredQty > 0 || i.expiringSoon > 0);
  if (exp.length) out.push({ key: "stock.expiry", severity: exp.some((i) => i.expiredQty > 0) ? "warning" : "info", title: `${exp.length} item${exp.length > 1 ? "s" : ""} with expired or expiring batches`, body: exp.slice(0, 6).map((i) => i.name).join(", "), href: "/admin/inventory?tab=expiry", adminOnly: true });
  if (overduePOs) out.push({ key: "po.overdue", severity: "warning", title: `${overduePOs} purchase order${overduePOs > 1 ? "s" : ""} past expected delivery`, href: "/admin/purchases", adminOnly: true });

  const described = subs.map((x) => describe(x, today));
  const pendingConfirm = described.filter((d) => d.effective === "PENDING").length;
  const expiring = described.filter((d) => d.effective === "ACTIVE" && d.daysLeft <= s.messExpiryAlertDays).length;
  const dues = described.filter((d) => d.pending > 0 && d.effective !== "PENDING");
  if (pendingConfirm) out.push({ key: "mess.pending", severity: "warning", title: `${pendingConfirm} mess registration${pendingConfirm > 1 ? "s" : ""} awaiting confirmation`, href: "/admin/mess?state=PENDING", adminOnly: true });
  if (expiring) out.push({ key: "mess.expiring", severity: "info", title: `${expiring} mess plan${expiring > 1 ? "s" : ""} expiring within ${s.messExpiryAlertDays} days`, href: "/admin/mess?state=EXPIRING", adminOnly: true });
  if (dues.length) out.push({ key: "mess.dues", severity: "warning", title: `${dues.length} mess customer${dues.length > 1 ? "s" : ""} with outstanding fees`, body: `₹${dues.reduce((t, d) => t + d.pending, 0).toLocaleString("en-IN")} pending`, href: "/admin/mess?state=DUES", adminOnly: true });

  if (pendingApps) out.push({ key: "pg.applications", severity: "warning", title: `${pendingApps} PG application${pendingApps > 1 ? "s" : ""} to review`, href: "/admin/pg?tab=applications", adminOnly: true });
  const dueDay = s.pgRentDueDay;
  if (Number(today.slice(8)) > dueDay) {
    const unpaidRent = residents.filter((r) => isoDate(r.joinedOn) < `${today.slice(0, 7)}-01` && r.payments.reduce((t, p) => t + toNum(p.amount), 0) < toNum(r.rent)).length;
    if (unpaidRent) out.push({ key: "pg.rent", severity: "warning", title: `${unpaidRent} PG resident${unpaidRent > 1 ? "s" : ""} haven't paid this month's rent (due on the ${dueDay}${dueDay === 1 ? "st" : dueDay === 2 ? "nd" : dueDay === 3 ? "rd" : "th"})`, href: "/admin/pg?tab=residents", adminOnly: true });
  }
  const rank = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
