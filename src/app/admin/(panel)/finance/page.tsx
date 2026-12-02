import Link from "next/link";
import { Download, Info } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, monthStart, rupees, todayISO } from "@/lib/format";
import { dailySeries, expensesByCategory, inventoryValue, totalsForRange, type DayPoint } from "@/lib/finance";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { DateFilter } from "@/components/admin/date-filter";
import { IncomeExpenseChart, ProfitChart, RankBars } from "@/components/admin/charts";
import { buttonClass } from "@/components/ui";
import { PrintButton } from "@/components/admin/print-button";

export const metadata = { title: "Revenue & reports" };

type Group = "day" | "week" | "month" | "year";

function bucket(points: DayPoint[], g: Group) {
  const key = (iso: string) => {
    if (g === "day") return iso;
    if (g === "month") return iso.slice(0, 7);
    if (g === "year") return iso.slice(0, 4);
    const d = dateOnly(iso);
    const dow = (d.getUTCDay() + 6) % 7; // Monday start
    return addDays(iso, -dow);
  };
  const map = new Map<string, DayPoint>();
  for (const p of points) {
    const k = key(p.date);
    const cur = map.get(k) ?? { date: k, restaurant: 0, mess: 0, pg: 0, income: 0, expenses: 0, profit: 0 };
    cur.restaurant += p.restaurant;
    cur.mess += p.mess;
    cur.pg += p.pg;
    cur.income += p.income;
    cur.expenses += p.expenses;
    cur.profit += p.profit;
    map.set(k, cur);
  }
  return [...map.values()];
}
function label(k: string, g: Group) {
  if (g === "year") return k;
  if (g === "month") return new Date(`${k}-01T00:00:00Z`).toLocaleString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
  if (g === "week") return `wk ${fmtDay(dateOnly(k), { day: "numeric", month: "short" })}`;
  return fmtDay(dateOnly(k), { day: "numeric", month: "short" });
}

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; g?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();
  const g = (["day", "week", "month", "year"].includes(sp.g ?? "") ? sp.g : "day") as Group;
  const defaults: Record<Group, string> = { day: addDays(today, -29), week: addDays(today, -83), month: `${addDays(today, -364).slice(0, 7)}-01`, year: `${Number(today.slice(0, 4)) - 2}-01-01` };
  const from = sp.from ?? defaults[g];
  const to = sp.to ?? today;

  const prevMonthEnd = addDays(monthStart(today), -1);
  const [totals, series, byCat, invValue, thisMonth, lastMonth] = await Promise.all([
    totalsForRange(from, to),
    dailySeries(from, to),
    expensesByCategory(from, to),
    inventoryValue(),
    totalsForRange(monthStart(today), today),
    totalsForRange(monthStart(prevMonthEnd), prevMonthEnd),
  ]);
  const rows = bucket(series, g);
  const chart = rows.map((r) => ({ label: label(r.date, g), full: label(r.date, g), income: r.income, expenses: r.expenses, profit: r.profit }));
  const change = (a: number, b: number) => (b === 0 ? null : Math.round(((a - b) / Math.abs(b)) * 100));
  const tabHref = (x: Group) => `/admin/finance?g=${x}`;

  return (
    <>
      <PageHeader
        title="Revenue & reports"
        description="Built only from recorded orders, mess & PG payments and expenses."
        actions={
          <>
            <PrintButton label="Print report" />
            <a href={`/admin/export/finance?from=${from}&to=${to}`} className={buttonClass("secondary")}>
              <Download className="size-4" /> Daily CSV
            </a>
          </>
        }
      />
      <Tabs
        active={g}
        tabs={[
          { key: "day", label: "Daily", href: tabHref("day") },
          { key: "week", label: "Weekly", href: tabHref("week") },
          { key: "month", label: "Monthly", href: tabHref("month") },
          { key: "year", label: "Yearly", href: tabHref("year") },
        ]}
      />
      <DateFilter from={from} to={to} extra={{ g }} />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gross income (recorded)" value={rupees(totals.income)} sub={`Restaurant ${rupees(totals.restaurant)} · Mess ${rupees(totals.mess)} · PG ${rupees(totals.pg)}`} />
        <Stat label="Operating expenses (recorded)" value={rupees(totals.expenses)} />
        <Stat label="Estimated operating profit" value={rupees(totals.profit)} tone={totals.profit < 0 ? "bad" : "good"} sub="Income − expenses (estimate)" />
        <Stat label="Restaurant orders" value={totals.orders} sub={totals.orders ? `Avg ${rupees(totals.restaurant / totals.orders)} per order` : "—"} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Income · this month vs last" value={rupees(thisMonth.income)} sub={change(thisMonth.income, lastMonth.income) === null ? `Last month ${rupees(lastMonth.income)}` : `${change(thisMonth.income, lastMonth.income)! >= 0 ? "▲" : "▼"} ${Math.abs(change(thisMonth.income, lastMonth.income)!)}% vs ${rupees(lastMonth.income)}`} />
        <Stat label="Expenses · this month vs last" value={rupees(thisMonth.expenses)} sub={`Last month ${rupees(lastMonth.expenses)}`} />
        <Stat label="Est. food cost (COGS)" value={totals.cogs ? rupees(totals.cogs) : "—"} sub={totals.cogs ? `${Math.round((totals.cogs / Math.max(1, totals.restaurant)) * 100)}% of sales · dishes with recipes only` : "Set up dish recipes to see this"} />
        <Stat label="Inventory value now" value={rupees(invValue)} sub="Stock on hand at average cost" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Income vs expenses">
          <IncomeExpenseChart data={chart} height={280} />
        </Panel>
        <Panel title="Expenses by category">
          <RankBars data={byCat} />
        </Panel>
      </div>
      <Panel title="Estimated operating profit" className="mt-6">
        <ProfitChart data={chart.map((c) => ({ label: c.label, full: c.full, profit: c.profit }))} />
      </Panel>

      <Panel title={`${g === "day" ? "Daily" : g === "week" ? "Weekly" : g === "month" ? "Monthly" : "Yearly"} breakdown`} className="mt-6" padded={false}>
        <Table head={["Period", "Restaurant", "Mess", "PG", "Income", "Expenses", "Est. profit"]}>
          {[...rows].reverse().map((r) => (
            <tr key={r.date}>
              <td className={`${td} whitespace-nowrap font-medium`}>{label(r.date, g)}</td>
              <td className={`${td} tabular-nums`}>{rupees(r.restaurant)}</td>
              <td className={`${td} tabular-nums`}>{rupees(r.mess)}</td>
              <td className={`${td} tabular-nums`}>{rupees(r.pg)}</td>
              <td className={`${td} font-semibold tabular-nums`}>{rupees(r.income)}</td>
              <td className={`${td} tabular-nums`}>{rupees(r.expenses)}</td>
              <td className={`${td} font-semibold tabular-nums ${r.profit < 0 ? "text-danger" : ""}`}>{rupees(r.profit)}</td>
            </tr>
          ))}
          <tr className="bg-cream/50 font-bold">
            <td className={td}>Total</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.restaurant)}</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.mess)}</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.pg)}</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.income)}</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.expenses)}</td>
            <td className={`${td} tabular-nums`}>{rupees(totals.profit)}</td>
          </tr>
        </Table>
      </Panel>

      <Panel title={<span className="inline-flex items-center gap-2"><Info className="size-4 text-muted" /> How these numbers are calculated</span>} className="mt-6">
        <ul className="grid gap-3 text-[13.5px] leading-relaxed text-ink-soft md:grid-cols-2">
          <li><b>Restaurant sales</b> — total of orders marked <i>Completed</i>, by completion date. Pending and cancelled orders are not counted.</li>
          <li><b>Mess &amp; PG income</b> — payments recorded in the Mess and PG sections, by payment date. <b>Security deposits are excluded</b> because they are owed back.</li>
          <li><b>Operating expenses</b> — every expense recorded (deleted ones excluded), including inventory purchases and salaries if you record them as expenses.</li>
          <li><b>Estimated operating profit</b> — income minus expenses. It is <b>not net profit</b>: taxes, loan repayments, depreciation and anything not entered are not included.</li>
          <li><b>Estimated food cost</b> — ingredient value deducted for completed orders, only for dishes with a recipe. Shown for information; it is not subtracted again because purchases are already expenses.</li>
          <li><b>Staff salaries</b> — recorded under Staff → payments. To include them in profit, also record them as an expense (Staff salaries category). <Link href="/admin/staff" className="text-terracotta hover:underline">Staff →</Link></li>
        </ul>
      </Panel>
    </>
  );
}
