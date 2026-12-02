import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { dailySeries } from "@/lib/finance";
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
    rows = [["Order #", "Placed (IST date)", "Status", "Type", "Source", "Customer", "Phone", "Items", "Subtotal", "Discount", "Total", "Payment", "Method"], ...data.map((o) => [o.number, istDateOf(o.createdAt), o.status, o.type, o.source, o.customerName, o.customerPhone, o.items.map((i) => `${i.quantity}x ${i.name}`).join("; "), toNum(o.subtotal), toNum(o.discount), toNum(o.total), o.paymentStatus, o.paymentMethod])];
  } else if (kind === "finance") {
    const data = await dailySeries(from, to);
    rows = [["Date", "Restaurant sales", "Mess income", "PG income", "Total income", "Expenses", "Estimated operating profit"], ...data.map((d) => [d.date, d.restaurant, d.mess, d.pg, d.income, d.expenses, d.profit])];
  } else if (kind === "inventory") {
    const data = await db.inventoryItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { supplier: true } });
    rows = [["Item", "Category", "Quantity", "Unit", "Cost per unit", "Value", "Min level", "Supplier"], ...data.map((i) => [i.name, i.category, toNum(i.quantity), i.unit, toNum(i.costPerUnit), Math.max(0, toNum(i.quantity)) * toNum(i.costPerUnit), toNum(i.minStock), i.supplier?.name ?? ""])];
  } else if (kind === "attendance") {
    const data = await db.attendance.findMany({ where: { date: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: [{ date: "asc" }], include: { worker: { select: { name: true } } } });
    rows = [["Date", "Worker", "Status", "Check in", "Check out", "Hours", "Notes"], ...data.map((a) => [isoDate(a.date), a.worker.name, a.status, a.checkIn, a.checkOut, a.hours ? toNum(a.hours) : null, a.notes])];
  } else if (kind === "mess-payments") {
    const data = await db.messPayment.findMany({ where: { paidOn: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: { paidOn: "asc" }, include: { member: { select: { name: true, phone: true } } } });
    rows = [["Paid on", "Member", "Phone", "Amount", "Period start", "Period end", "Method", "Notes"], ...data.map((p) => [isoDate(p.paidOn), p.member.name, p.member.phone, toNum(p.amount), isoDate(p.periodStart), isoDate(p.periodEnd), p.method, p.notes])];
  } else if (kind === "pg-payments") {
    const data = await db.pgPayment.findMany({ where: { paidOn: { gte: dateOnly(from), lte: dateOnly(to) } }, orderBy: { paidOn: "asc" }, include: { resident: { select: { name: true, phone: true } } } });
    rows = [["Paid on", "Resident", "Phone", "Type", "Amount", "For month", "Method", "Notes"], ...data.map((p) => [isoDate(p.paidOn), p.resident.name, p.resident.phone, p.type, toNum(p.amount), p.forMonth ? isoDate(p.forMonth).slice(0, 7) : "", p.method, p.notes])];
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
