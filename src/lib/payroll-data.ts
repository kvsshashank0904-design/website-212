import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import { dateOnly, monthEnd, toNum } from "./format";
import { monthlyStatement } from "./payroll";

/**
 * Monthly statements for staff. "Paid" counts salary payments recorded as PAID or PARTIAL
 * whose period starts in this month. Workers inactive and with no activity this month are skipped.
 */
export async function getPayrollMonth(month: string, workerId?: string) {
  const start = `${month}-01`;
  const end = monthEnd(start);
  const range = { gte: dateOnly(start), lte: dateOnly(end) };
  const [s, workers] = await Promise.all([
    getSettings(),
    db.worker.findMany({
      where: workerId ? { id: workerId } : {},
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        attendance: { where: { date: range } },
        adjustments: { where: { month: dateOnly(start) }, orderBy: { date: "asc" } },
        payments: { where: { periodStart: range }, orderBy: { createdAt: "asc" } },
      },
    }),
  ]);
  const rows = workers
    .filter((w) => w.isActive || w.attendance.length || w.adjustments.length || w.payments.length)
    .filter((w) => !w.joiningDate || w.joiningDate <= dateOnly(end))
    .map((w) => {
      const paid = w.payments.filter((p) => p.status !== "PENDING").reduce((t, p) => t + toNum(p.amount), 0);
      const st = monthlyStatement(w, w.attendance, w.adjustments, paid, s, start);
      return { worker: w, st };
    });
  return { settings: s, start, end, rows };
}
