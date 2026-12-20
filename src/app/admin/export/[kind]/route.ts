import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { dailySeries } from "@/lib/finance";
import { getInventoryForecast } from "@/lib/inventory-forecast";
import { getSettings } from "@/lib/settings";
import { addDays, dateOnly, isoDate, istDateOf, istRange, monthStart, toNum, todayISO } from "@/lib/format";

// CSV exports for the owner. Values starting with = + - @ are prefixed to prevent
// spreadsheet formula injection from customer-entered text.
function csv(rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  const valid = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const to = valid(url.searchParams.get("to")) ?? todayISO();
  const from = valid(url.searchParams.get("from")) ?? (kind === "finance" ? addDays(to, -29) : monthStart(to));
  let rows: (string | number | null)[][] = [];

  if (kind === "expenses") {
    const cat = url.searchParams.get("cat");
    const data = await db.expense.findMany({
      where: { deletedAt: null, date: { gte: dateOnly(from), lte: dateOnly(to) }, ...(cat ? { categoryId: cat } : {}) },
      orderBy: { date: "asc" },
      include: { category: true },
    });
    rows = [["Date", "Title", "Category", "Unit", "Payment method", "Amount", "Recurring", "Notes"], ...data.map((e) => [isoDate(e.date), e.title, e.category.name, e.unit, e.paymentMethod, toNum(e.amount), e.recurrence, e.notes])];
  } else if (kind === "orders") {
    const [s, e] = istRange(from, to);
    const data = await db.order.findMany({ where: { createdAt: { gte: s, lt: e } }, orderBy: { createdAt: "asc" }, include: { items: true } });
    rows = [["Order #", "Placed (IST date)", "Status", "Type", "Source", "Customer", "Phone", "Items", "Subtotal", "Discount", "Tax", "Total", "Refunded", "Payment", "Method", "Txn ref"], ...data.map((o) => [o.number, istDateOf(o.createdAt), o.status, o.type, o.source, o.customerName, o.customerPhone, o.items.map((i) => `${i.quantity}x ${i.name}`).join("; "), toNum(o.subtotal), toNum(o.discount), toNum(o.taxAmount), toNum(o.total), toNum(o.refundAmount), o.paymentStatus, o.paymentMethod, o.paymentRef])];
  } else if (kind === "finance") {
    const data = await dailySeries(from, to);
    rows = [["Date", "Restaurant sales", "Mess income", "PG income", "Total income", "Expenses", "Estimated operating profit"], ...data.map((d) => [d.date, d.restaurant, d.mess, d.pg, d.income, d.expenses, d.profit])];
  } else if (kind === "inventory") {
    const data = await getInventoryForecast(await getSettings());
    rows = [["Item", "Category", "Available", "Unit", "Daily usage", "Days remaining", "Runs out on", "Status", "Suggested re-order", "Min level", "Cost per unit", "Value", "Supplier"], ...data.map((i) => [i.name, i.category, i.quantity, i.unit, i.dailyUsage, i.daysRemaining, i.depletesOn, i.status, i.suggestedQty || null, i.minStock, i.costPerUnit, Math.round(Math.max(0, i.quantity) * i.costPerUnit * 100) / 100, i.supplierName])];
  } else if (kind === "purchases") {
    const data = await db.purchaseOrder.findMany({ where: { createdAt: { gte: istRange(from, to)[0], lt: istRange(from, to)[1] } }, orderBy: { number: "asc" }, include: { supplier: true, lines: { include: { item: true } } } });
    rows = [["PO #", "Status", "Supplier", "Ordered", "Received", "Invoice", "Lines", "Total"], ...data.map((p) => [p.number, p.status, p.supplier?.name ?? "", p.orderedOn ? isoDate(p.orderedOn) : "", p.receivedOn ? isoDate(p.receivedOn) : "", p.invoiceNumber, p.lines.map((l) => `${toNum(l.receivedQty) || toNum(l.quantity)} ${l.item.unit} ${l.item.name}`).join("; "), toNum(p.total)])];
  } else if (kind === "attendance") {
    const data = await db.attendance.findMany({ where: { date: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: [{ date: "asc" }], include: { worker: { select: { name: true } } } });
    rows = [["Date", "Worker", "Status", "Check in", "Check out", "Break (min)", "Hours", "Late", "Late (min)", "Overtime (h)", "Notes"], ...data.map((a) => [isoDate(a.date), a.worker.name, a.status, a.checkIn, a.checkOut, a.breakMinutes, a.hours ? toNum(a.hours) : null, a.isLate ? "yes" : "", a.lateMinutes || null, a.overtimeHours ? toNum(a.overtimeHours) : null, a.notes])];
  } else if (kind === "mess-payments") {
    const data = await db.messPayment.findMany({ where: { paidOn: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: { paidOn: "asc" }, include: { member: { select: { name: true, phone: true } }, subscription: { select: { code: true, planName: true } } } });
    rows = [["Date", "Member", "Phone", "Type", "Amount (signed)", "Subscription", "Plan", "Period start", "Period end", "Method", "Reference", "Notes"], ...data.map((p) => [isoDate(p.paidOn), p.member.name, p.member.phone, p.type, (p.type === "REFUND" ? -1 : 1) * toNum(p.amount), p.subscription?.code ?? "", p.subscription?.planName ?? "", isoDate(p.periodStart), isoDate(p.periodEnd), p.method, p.reference, p.notes])];
  } else if (kind === "pg-payments") {
    const data = await db.pgPayment.findMany({ where: { paidOn: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: { paidOn: "asc" }, include: { resident: { select: { name: true, phone: true } } } });
    rows = [["Paid on", "Resident", "Phone", "Type", "Amount", "For month", "Method", "Reference", "Notes"], ...data.map((p) => [isoDate(p.paidOn), p.resident.name, p.resident.phone, p.type, toNum(p.amount), p.forMonth ? isoDate(p.forMonth).slice(0, 7) : "", p.method, p.reference, p.notes])];
  } else if (kind === "salaries") {
    const data = await db.salaryPayment.findMany({ where: { periodStart: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: { periodStart: "asc" }, include: { worker: { select: { name: true } } } });
    rows = [["Worker", "Period start", "Period end", "Amount paid", "Suggested", "Status", "Method", "Paid on", "Notes"], ...data.map((p) => [p.worker.name, isoDate(p.periodStart), isoDate(p.periodEnd), toNum(p.amount), p.calculatedAmount ? toNum(p.calculatedAmount) : null, p.status, p.method, p.paidOn ? isoDate(p.paidOn) : "", p.notes])];
  } else {
    return new Response("Unknown export", { status: 404 });
  }

  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bks-${kind}-${from}-to-${to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
