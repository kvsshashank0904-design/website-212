import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, istRange, monthStart, qty, rupees, toNum, todayISO } from "@/lib/format";
import { PAYMENT_METHOD, ORDER_TYPE } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, td, Note } from "@/components/admin/parts";
import { DateFilter } from "@/components/admin/date-filter";
import { RankBars, UsageBars } from "@/components/admin/charts";
import { PrintButton } from "@/components/admin/print-button";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();
  const from = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : monthStart(today);
  const to = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) && sp.to >= from ? sp.to : today;
  const [s, e] = istRange(from, to);
  const dr = { gte: dateOnly(from), lte: dateOnly(to) };
  const completed = { status: "COMPLETED" as const, completedAt: { gte: s, lt: e } };

  const [sales, cancelled, items, byType, byMethod, daily, hourly, consumption, purchases, attendance, workers, newSubs, messByPlan, pgColl, apps, beds] = await Promise.all([
    db.order.aggregate({ where: completed, _sum: { total: true, refundAmount: true, discount: true, taxAmount: true }, _count: true }),
    db.order.count({ where: { status: "CANCELLED", createdAt: { gte: s, lt: e } } }),
    db.orderItem.groupBy({ by: ["name"], where: { order: completed }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { lineTotal: "desc" } }, take: 40 }),
    db.order.groupBy({ by: ["type"], where: completed, _sum: { total: true }, _count: true }),
    db.order.groupBy({ by: ["paymentMethod"], where: { ...completed, paymentStatus: { in: ["PAID", "REFUNDED"] } }, _sum: { total: true }, _count: true }),
    db.$queryRaw<{ d: Date; v: Prisma.Decimal; n: bigint }[]>`
      SELECT date_trunc('day', "completedAt" AT TIME ZONE 'Asia/Kolkata')::date AS d, SUM("total" - COALESCE("refundAmount",0)) AS v, COUNT(*) AS n
      FROM "Order" WHERE "status" = 'COMPLETED' AND "completedAt" >= ${s} AND "completedAt" < ${e} GROUP BY 1`,
    db.$queryRaw<{ h: number; n: bigint }[]>`
      SELECT EXTRACT(HOUR FROM "createdAt" AT TIME ZONE 'Asia/Kolkata')::int AS h, COUNT(*) AS n
      FROM "Order" WHERE "status" <> 'CANCELLED' AND "createdAt" >= ${s} AND "createdAt" < ${e} GROUP BY 1`,
    db.$queryRaw<{ name: string; unit: string; used: number; wasted: number; value: number }[]>`
      SELECT i."name", i."unit",
        SUM(CASE WHEN m."type" IN ('CONSUMPTION','REVERSAL') THEN -m."quantity" ELSE 0 END)::float AS used,
        SUM(CASE WHEN m."type" = 'WASTAGE' THEN -m."quantity" ELSE 0 END)::float AS wasted,
        SUM(-m."quantity" * COALESCE(m."unitCost", i."costPerUnit"))::float AS value
      FROM "InventoryMovement" m JOIN "InventoryItem" i ON i."id" = m."itemId"
      WHERE m."type" IN ('CONSUMPTION','WASTAGE','REVERSAL') AND m."createdAt" >= ${s} AND m."createdAt" < ${e}
      GROUP BY i."name", i."unit" ORDER BY value DESC NULLS LAST LIMIT 30`,
    db.purchaseOrder.findMany({ where: { status: "RECEIVED", receivedOn: dr }, select: { total: true, supplier: { select: { name: true } } } }),
    db.attendance.groupBy({ by: ["workerId", "status"], where: { date: dr }, _count: true }),
    db.worker.findMany({ select: { id: true, name: true } }),
    db.messSubscription.count({ where: { createdAt: { gte: s, lt: e } } }),
    db.$queryRaw<{ plan: string; v: number }[]>`
      SELECT COALESCE(s."planName", 'Other') AS plan, SUM(CASE WHEN p."type" = 'REFUND' THEN -p."amount" ELSE p."amount" END)::float AS v
      FROM "MessPayment" p LEFT JOIN "MessSubscription" s ON s."id" = p."subscriptionId"
      WHERE p."paidOn" BETWEEN ${dateOnly(from)} AND ${dateOnly(to)} GROUP BY 1 ORDER BY 2 DESC`,
    db.pgPayment.groupBy({ by: ["type"], where: { paidOn: dr }, _sum: { amount: true } }),
    db.pgApplication.groupBy({ by: ["status"], where: { createdAt: { gte: s, lt: e } }, _count: true }),
    db.pgBed.findMany({ where: { room: { status: "ACTIVE" } }, select: { _count: { select: { residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } } } } } } }),
  ]);
  const lateCounts = await db.attendance.groupBy({ by: ["workerId"], where: { date: dr, isLate: true }, _count: true });

  const net = toNum(sales._sum.total) - toNum(sales._sum.refundAmount);
  const dmap = new Map(daily.map((r) => [r.d.toISOString().slice(0, 10), toNum(r.v)]));
  const days: { label: string; full: string; value: number }[] = [];
  for (let d = from; d <= to && days.length < 120; d = addDays(d, 1)) days.push({ label: d.slice(8), full: fmtDay(dateOnly(d), { weekday: "short", day: "numeric", month: "short" }), value: Math.round(dmap.get(d) ?? 0) });
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: String(h), full: `${h}:00–${h + 1}:00`, value: Number(hourly.find((x) => x.h === h)?.n ?? 0) })).filter((x, i, arr) => x.value || (i >= 7 && i <= 23) || arr.some((y) => y.value));
  const suppliers = new Map<string, number>();
  for (const p of purchases) suppliers.set(p.supplier?.name ?? "No supplier", (suppliers.get(p.supplier?.name ?? "No supplier") ?? 0) + toNum(p.total));
  const att = workers
    .map((w) => {
      const c = (st: string) => attendance.find((a) => a.workerId === w.id && a.status === st)?._count ?? 0;
      return { name: w.name, present: c("PRESENT"), half: c("HALF_DAY"), absent: c("ABSENT"), leave: c("LEAVE"), late: lateCounts.find((l) => l.workerId === w.id)?._count ?? 0 };
    })
    .filter((r) => r.present + r.half + r.absent + r.leave > 0);
  const pg = (t: string) => toNum(pgColl.find((x) => x.type === t)?._sum.amount);
  const occupied = beds.filter((b) => b._count.residents > 0).length;

  return (
    <>
      <PageHeader title="Reports" description="Sales, item performance, stock usage, purchases, attendance, mess and PG for any period." actions={<PrintButton />} />
      <div className="mb-5 print:hidden">
        <DateFilter from={from} to={to} />
      </div>

      <h2 className="mb-3 text-[17px] font-bold">Sales</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Net sales" value={rupees(net)} sub={`${sales._count} completed orders`} />
        <Stat label="Average order" value={sales._count ? rupees(net / sales._count) : "—"} />
        <Stat label="Discounts given" value={rupees(sales._sum.discount ?? 0)} />
        <Stat label="Refunds" value={rupees(sales._sum.refundAmount ?? 0)} />
        <Stat label="Cancelled orders" value={cancelled} sub={sales._count + cancelled ? `${Math.round((cancelled / (sales._count + cancelled)) * 100)}% of orders` : undefined} tone={cancelled ? "warn" : undefined} />
      </div>
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <Panel title="Daily net sales (₹)">
          <UsageBars data={days} unit="₹" empty="No completed orders in this period." />
        </Panel>
        <Panel title="Orders by hour of day">
          <UsageBars data={hours} unit="orders" empty="No orders in this period." />
        </Panel>
        <Panel title="Top dishes by revenue">
          <RankBars data={items.slice(0, 12).map((i) => ({ name: `${i.name} · ${i._sum.quantity ?? 0} sold`, value: Math.round(toNum(i._sum.lineTotal)) }))} />
        </Panel>
        <div className="space-y-6">
          <Panel title="By order type">
            <RankBars data={byType.map((t) => ({ name: `${ORDER_TYPE[t.type]} · ${t._count}`, value: Math.round(toNum(t._sum.total)) }))} />
          </Panel>
          <Panel title="By payment method">
            <RankBars data={byMethod.map((m) => ({ name: `${m.paymentMethod ? PAYMENT_METHOD[m.paymentMethod] : "Not set"} · ${m._count}`, value: Math.round(toNum(m._sum.total)) }))} />
          </Panel>
        </div>
      </div>

      <Panel title="Item-wise sales" padded={false} className="mb-8">
        {items.length === 0 ? (
          <p className="px-5 py-6 text-[13.5px] text-muted">No completed orders in this period.</p>
        ) : (
          <Table head={["Dish", "Quantity sold", "Revenue", "Share"]}>
            {items.map((i) => (
              <tr key={i.name}>
                <td className={`${td} font-medium`}>{i.name}</td>
                <td className={`${td} tabular-nums`}>{i._sum.quantity ?? 0}</td>
                <td className={`${td} tabular-nums`}>{rupees(i._sum.lineTotal ?? 0)}</td>
                <td className={`${td} tabular-nums text-muted`}>{toNum(sales._sum.total) ? `${Math.round((toNum(i._sum.lineTotal) / (toNum(sales._sum.total) + toNum(sales._sum.discount))) * 100)}%` : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <h2 className="mb-3 text-[17px] font-bold">Stock & purchases</h2>
      <div className="mb-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Ingredient usage & wastage" padded={false}>
          {consumption.length === 0 ? (
            <p className="px-5 py-6 text-[13.5px] text-muted">No stock usage recorded in this period.</p>
          ) : (
            <Table head={["Item", "Used", "Wasted", "Value"]}>
              {consumption.map((c) => (
                <tr key={c.name}>
                  <td className={`${td} font-medium`}>{c.name}</td>
                  <td className={`${td} tabular-nums`}>{qty(c.used)} {c.unit}</td>
                  <td className={`${td} tabular-nums ${c.wasted ? "text-danger" : ""}`}>{c.wasted ? `${qty(c.wasted)} ${c.unit}` : "—"}</td>
                  <td className={`${td} tabular-nums`}>{rupees(c.value ?? 0)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title={`Purchases received · ${rupees(purchases.reduce((t, p) => t + toNum(p.total), 0))}`}>
          <RankBars data={[...suppliers].map(([name, value]) => ({ name, value: Math.round(value) })).sort((a, b) => b.value - a.value)} />
        </Panel>
      </div>

      <h2 className="mb-3 text-[17px] font-bold">Staff attendance</h2>
      <Panel padded={false} className="mb-8">
        {att.length === 0 ? (
          <p className="px-5 py-6 text-[13.5px] text-muted">No attendance recorded in this period.</p>
        ) : (
          <Table head={["Staff", "Present", "Half day", "Absent", "Leave", "Late"]}>
            {att.map((r) => (
              <tr key={r.name}>
                <td className={`${td} font-medium`}>{r.name}</td>
                <td className={`${td} tabular-nums`}>{r.present}</td>
                <td className={`${td} tabular-nums`}>{r.half}</td>
                <td className={`${td} tabular-nums ${r.absent ? "text-danger" : ""}`}>{r.absent}</td>
                <td className={`${td} tabular-nums`}>{r.leave}</td>
                <td className={`${td} tabular-nums ${r.late ? "text-[#8a5a12]" : ""}`}>{r.late}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <h2 className="mb-3 text-[17px] font-bold">Mess & PG</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="New mess subscriptions" value={newSubs} />
        <Stat label="Mess collections (net)" value={rupees(messByPlan.reduce((t, m) => t + m.v, 0))} />
        <Stat label="PG occupancy now" value={beds.length ? `${Math.round((occupied / beds.length) * 100)}%` : "—"} sub={`${occupied} of ${beds.length} beds`} />
        <Stat label="PG rent collected" value={rupees(pg("RENT") + pg("OTHER"))} sub={`Advances ${rupees(pg("DEPOSIT"))} · refunded ${rupees(pg("DEPOSIT_REFUND"))}`} />
      </div>
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Mess revenue by plan">
          <RankBars data={messByPlan.map((m) => ({ name: m.plan, value: Math.round(m.v) }))} />
        </Panel>
        <Panel title="PG applications in this period">
          <RankBars unit="" data={apps.map((a) => ({ name: a.status.charAt(0) + a.status.slice(1).toLowerCase(), value: a._count }))} />
        </Panel>
      </div>
      <Note>All figures come only from what has been recorded in the dashboard. Sales are dated by completion time; refunds are subtracted from net sales. For income vs. expenses and estimated profit, see Revenue &amp; profit.</Note>
    </>
  );
}
