import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { addDays, dateOnly, fmtDateTime, istDayRange, monthStart, rupees, todayISO, fmtDay, qty } from "@/lib/format";
import { dailySeries, expensesByCategory, inventoryValue, monthlySeries, totalsForRange } from "@/lib/finance";
import { lowStockItems } from "@/lib/admin-data";
import { computeAlerts } from "@/lib/alerts";
import { ORDER_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Stat, Note } from "@/components/admin/parts";
import { IncomeExpenseChart, ProfitChart, RankBars } from "@/components/admin/charts";
import { Badge } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";

export const metadata = { title: "Overview" };

export default async function Overview({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const user = await requireStaff();
  const isAdmin = user.role === "ADMIN";
  const today = todayISO();
  const [dayStart, dayEnd] = istDayRange(today);
  const mStart = monthStart(today);

  const [ordersToday, pending, completedToday, recentOrders, outOfStock, low, workers, attendanceToday, messActive, messDue, beds, occupied] = await Promise.all([
    db.order.count({ where: { createdAt: { gte: dayStart, lt: dayEnd } } }),
    db.order.count({ where: { status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } } }),
    db.order.count({ where: { status: "COMPLETED", completedAt: { gte: dayStart, lt: dayEnd } } }),
    db.order.findMany({ where: { status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } }, orderBy: { createdAt: "asc" }, take: 6 }),
    db.menuItem.count({ where: { availability: { not: "AVAILABLE" } } }),
    lowStockItems(),
    db.worker.count({ where: { isActive: true } }),
    db.attendance.groupBy({ by: ["status"], where: { date: dateOnly(today) }, _count: true }),
    db.messSubscription.count({ where: { status: "ACTIVE", startDate: { lte: dateOnly(today) }, endDate: { gte: dateOnly(today) } } }),
    db.messSubscription.count({ where: { status: "PENDING" } }),
    db.pgBed.count({ where: { room: { status: "ACTIVE" } } }),
    db.pgResident.count({ where: { status: "ACTIVE", bedId: { not: null } } }),
  ]);
  const att = Object.fromEntries(attendanceToday.map((a) => [a.status, a._count]));
  const present = (att.PRESENT ?? 0) + (att.HALF_DAY ?? 0);
  const marked = attendanceToday.reduce((s, a) => s + a._count, 0);

  const fin = isAdmin
    ? await Promise.all([totalsForRange(today, today), totalsForRange(mStart, today), dailySeries(addDays(today, -13), today), monthlySeries(today, 6), expensesByCategory(mStart, today), inventoryValue()])
    : null;
  const alerts = await computeAlerts(isAdmin);
  const activity = isAdmin ? await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { name: true } } } }) : [];

  return (
    <>
      <AutoRefresh seconds={60} />
      <PageHeader title={`Good ${greeting()}, ${user.name.split(" ")[0]}`} description={`${fmtDay(dateOnly(today), { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · figures are live from recorded data.`} />
      {denied ? (
        <div className="mb-5">
          <Note tone="warn">That page is for the owner account only.</Note>
        </div>
      ) : null}

      {alerts.length ? (
        <Panel title="Needs attention" className="mb-5" action={<Link href="/admin/notifications" className="text-[13px] font-semibold text-terracotta">All alerts →</Link>} padded={false}>
          <ul className="divide-y divide-line">
            {alerts.slice(0, 5).map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="flex items-center gap-3 px-5 py-2.5 text-[14px] hover:bg-cream/40">
                  <span className={`size-2 shrink-0 rounded-full ${a.severity === "critical" ? "bg-danger" : a.severity === "warning" ? "bg-saffron" : "bg-sand"}`} />
                  <span className="font-medium">{a.title}</span>
                  {a.body ? <span className="truncate text-[12.5px] text-muted">{a.body}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {fin ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Today's sales" value={rupees(fin[0].restaurant)} sub={`${completedToday} completed order${completedToday === 1 ? "" : "s"}`} href="/admin/orders" />
          <Stat label="Today's expenses" value={rupees(fin[0].expenses)} href="/admin/expenses" />
          <Stat label="Est. profit today" value={rupees(fin[0].profit)} sub="All income − expenses" tone={fin[0].profit < 0 ? "bad" : undefined} href="/admin/finance" />
          <Stat label="Inventory value" value={rupees(fin[5])} sub="At average cost" href="/admin/inventory" />
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders today" value={ordersToday} sub={`${completedToday} completed`} href="/admin/orders" />
        <Stat label="Open orders" value={pending} tone={pending ? "warn" : undefined} sub="Pending → ready" href="/admin/orders" />
        <Stat label="Low stock alerts" value={low.length} tone={low.length ? "bad" : "good"} sub={`${outOfStock} dish${outOfStock === 1 ? "" : "es"} switched off`} href={isAdmin ? "/admin/inventory" : "/admin/menu"} />
        <Stat label="Staff present" value={`${present}/${workers}`} sub={marked < workers ? `${workers - marked} not marked yet` : "All marked"} href="/admin/attendance" />
      </div>

      {fin ? (
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Income this month" value={rupees(fin[1].income)} sub={`Restaurant ${rupees(fin[1].restaurant)} · Mess ${rupees(fin[1].mess)} · PG ${rupees(fin[1].pg)}`} href="/admin/finance" />
          <Stat label="Expenses this month" value={rupees(fin[1].expenses)} href="/admin/expenses" />
          <Stat label="Mess" value={`${messActive} active`} sub={messDue ? `${messDue} registration${messDue > 1 ? "s" : ""} to confirm` : "No registrations waiting"} tone={messDue ? "warn" : undefined} href="/admin/mess" />
          <Stat label="PG occupancy" value={beds ? `${Math.round((occupied / beds) * 100)}%` : "—"} sub={beds ? `${occupied} of ${beds} beds · ${beds - occupied} vacant` : "Add rooms to start"} href="/admin/pg" />
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {fin ? (
          <Panel title="Income vs expenses · last 14 days" action={<Link href="/admin/finance" className="text-[13px] font-semibold text-terracotta">Reports →</Link>}>
            <IncomeExpenseChart data={fin[2].map((d) => ({ label: d.date.slice(8), full: fmtDay(dateOnly(d.date), { weekday: "short", day: "numeric", month: "short" }), income: d.income, expenses: d.expenses }))} />
          </Panel>
        ) : null}

        <Panel title="Orders in progress" action={<Link href="/admin/orders" className="text-[13px] font-semibold text-terracotta">All orders →</Link>} padded={false}>
          {recentOrders.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13.5px] text-muted">No open orders right now.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recentOrders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-cream/50">
                    <span className="font-bold tabular-nums">#{o.number}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-soft">{o.customerName}</span>
                    <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                    <span className="w-14 text-right text-[13.5px] font-semibold tabular-nums">{rupees(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {fin ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Estimated profit · last 6 months">
            <ProfitChart data={fin[3].map((m) => ({ label: new Date(`${m.month}-01T00:00:00Z`).toLocaleString("en-IN", { month: "short", timeZone: "UTC" }), full: m.month, profit: m.profit }))} />
            <p className="mt-3 text-[12px] text-muted">Recorded income minus recorded expenses. An estimate — not net profit.</p>
          </Panel>
          <Panel title="Expenses by category · this month">
            <RankBars data={fin[4].slice(0, 8)} />
          </Panel>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 text-danger" /> Stock alerts</span>} padded={false}>
          {low.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">No items below their minimum level. Set minimum levels in Inventory to get alerts.</p>
          ) : (
            <ul className="divide-y divide-line">
              {low.slice(0, 8).map((i) => (
                <li key={i.id} className="flex items-center justify-between px-5 py-2.5 text-[14px]">
                  <Link href={isAdmin ? `/admin/inventory/${i.id}` : "#"} className="font-medium hover:underline">
                    {i.name}
                  </Link>
                  <span className={i.quantity <= 0 ? "font-semibold text-danger" : "text-[#8a5a12]"}>
                    {qty(i.quantity)} {i.unit} <span className="text-muted">/ min {qty(i.minStock)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {isAdmin ? (
          <Panel title="Recent activity" action={<Link href="/admin/audit" className="inline-flex items-center gap-1 text-[13px] font-semibold text-terracotta">Log <ArrowRight className="size-3.5" /></Link>} padded={false}>
            {activity.length === 0 ? (
              <p className="px-5 py-8 text-center text-[13.5px] text-muted">Changes made in the dashboard will be listed here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {activity.map((a) => (
                  <li key={a.id} className="px-5 py-2.5 text-[13.5px]">
                    <p className="truncate">
                      <span className="font-semibold">{a.user?.name ?? "System"}</span> <span className="text-ink-soft">{a.summary ?? `${a.action} ${a.entity}`}</span>
                    </p>
                    <p className="text-[12px] text-muted">{fmtDateTime(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : null}
      </div>
    </>
  );
}

function greeting() {
  const h = new Date(Date.now() + 5.5 * 3600_000).getUTCHours();
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
