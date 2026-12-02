import type { Prisma } from "@prisma/client";
import { Download, Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, isoDate, monthStart, rupees, toNum, todayISO } from "@/lib/format";
import { expensesByCategory } from "@/lib/finance";
import { PAYMENT_METHOD, UNIT } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { DateFilter } from "@/components/admin/date-filter";
import { RankBars } from "@/components/admin/charts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { CategoriesButton, ExpenseButton } from "./expense-client";
import { deleteExpenseAction, repeatExpenseAction } from "./actions";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string; cat?: string; unit?: string; tab?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();
  const from = sp.from ?? monthStart(today);
  const to = sp.to ?? today;
  const deleted = sp.tab === "deleted";
  const where: Prisma.ExpenseWhereInput = {
    deletedAt: deleted ? { not: null } : null,
    date: { gte: dateOnly(from), lte: dateOnly(to) },
    ...(sp.cat ? { categoryId: sp.cat } : {}),
    ...(sp.unit ? { unit: sp.unit as never } : {}),
    ...(sp.q ? { OR: [{ title: { contains: sp.q, mode: "insensitive" } }, { notes: { contains: sp.q, mode: "insensitive" } }] } : {}),
  };
  const yStart = `${today.slice(0, 4)}-01-01`;
  const sumFor = (f: string, t: string) => db.expense.aggregate({ where: { deletedAt: null, date: { gte: dateOnly(f), lte: dateOnly(t) } }, _sum: { amount: true } });
  const [expenses, categories, total, byCat, todaySum, monthSum, yearSum, recurring] = await Promise.all([
    db.expense.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 300, include: { category: true, createdBy: { select: { name: true } } } }),
    db.expenseCategory.findMany({ orderBy: { name: "asc" } }),
    db.expense.aggregate({ where, _sum: { amount: true }, _count: true }),
    expensesByCategory(from, to),
    sumFor(today, today),
    sumFor(monthStart(today), today),
    sumFor(yStart, today),
    db.expense.findMany({ where: { deletedAt: null, recurrence: { not: "NONE" } }, distinct: ["title", "categoryId"], orderBy: { date: "desc" }, include: { category: true } }),
  ]);
  const days = Math.max(1, Math.round((dateOnly(to).getTime() - dateOnly(from).getTime()) / 86400_000) + 1);
  const qs = new URLSearchParams({ from, to, ...(sp.cat ? { cat: sp.cat } : {}), ...(sp.unit ? { unit: sp.unit } : {}) }).toString();
  const cats = categories.map((c) => ({ id: c.id, name: c.name, color: c.color, isActive: c.isActive }));
  const dueRecurring = recurring.filter((r) => {
    const next = new Date(r.date);
    if (r.recurrence === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
    if (r.recurrence === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + 1);
    if (r.recurrence === "YEARLY") next.setUTCFullYear(next.getUTCFullYear() + 1);
    return isoDate(next) <= addDays(today, 3);
  });

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Everything the business spends. Deleted expenses are kept separately for the audit trail."
        actions={
          <>
            <a href={`/admin/export/expenses?${qs}`} className={buttonClass("secondary")}>
              <Download className="size-4" /> CSV
            </a>
            <CategoriesButton categories={cats} />
            <ExpenseButton categories={cats.filter((c) => c.isActive)} />
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today" value={rupees(todaySum._sum.amount ?? 0)} />
        <Stat label="This month" value={rupees(monthSum._sum.amount ?? 0)} />
        <Stat label="This year" value={rupees(yearSum._sum.amount ?? 0)} />
        <Stat label="Selected period" value={rupees(total._sum.amount ?? 0)} sub={`${total._count} entries · ${rupees(toNum(total._sum.amount) / days)}/day avg`} />
      </div>

      {dueRecurring.length ? (
        <Panel title="Recurring expenses due" className="mb-5" padded={false}>
          <ul className="divide-y divide-line">
            {dueRecurring.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[14px]">
                <span className="flex-1 font-medium">
                  {r.title} <span className="text-muted">· {r.category.name} · last {fmtDay(r.date)} · {rupees(r.amount)}</span>
                </span>
                <ActionButton action={repeatExpenseAction} fields={{ id: r.id }}>
                  Record next {r.recurrence.toLowerCase().replace("ly", "")}
                </ActionButton>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Tabs
        active={deleted ? "deleted" : "active"}
        tabs={[
          { key: "active", label: "Expenses", href: `/admin/expenses?${qs}` },
          { key: "deleted", label: "Deleted", href: `/admin/expenses?${qs}&tab=deleted` },
        ]}
      />
      <DateFilter from={from} to={to} extra={{ ...(sp.cat ? { cat: sp.cat } : {}), ...(sp.unit ? { unit: sp.unit } : {}), ...(deleted ? { tab: "deleted" } : {}) }} search={sp.q} searchPlaceholder="Search title or notes">
        <form className="flex gap-1.5">
          <input type="hidden" name="from" value={from} />
          <input type="hidden" name="to" value={to} />
          <select name="cat" defaultValue={sp.cat ?? ""} className="h-9 rounded-xl border border-line bg-paper px-2 text-[13px]">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select name="unit" defaultValue={sp.unit ?? ""} className="h-9 rounded-xl border border-line bg-paper px-2 text-[13px]">
            <option value="">All units</option>
            {Object.entries(UNIT).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="h-9 rounded-xl bg-ink px-3 text-[13px] font-semibold text-ivory">Apply</button>
        </form>
      </DateFilter>

      <div className="mt-4 grid gap-6 xl:grid-cols-[1fr_320px]">
        <Panel padded={false}>
          {expenses.length === 0 ? (
            <div className="p-5">
              <EmptyState title={deleted ? "No deleted expenses" : "No expenses in this period"}>{deleted ? null : "Use “Add expense” to record bills, salaries, purchases and more."}</EmptyState>
            </div>
          ) : (
            <Table head={["Date", "Expense", "Category", "Unit", "Paid by", "Amount", ""]}>
              {expenses.map((e) => (
                <tr key={e.id} className="hover:bg-cream/40">
                  <td className={`${td} whitespace-nowrap text-ink-soft`}>{fmtDay(e.date, { day: "numeric", month: "short" })}</td>
                  <td className={td}>
                    <p className="font-medium">
                      {e.title}
                      {e.receiptKey ? (
                        <a href={`/admin/files/${e.receiptKey}`} target="_blank" className="ml-1.5 inline-flex align-middle text-terracotta" title="View receipt">
                          <Paperclip className="size-3.5" />
                        </a>
                      ) : null}
                      {e.recurrence !== "NONE" ? <Badge tone="blue" className="ml-1.5">{e.recurrence.toLowerCase()}</Badge> : null}
                    </p>
                    {e.notes ? <p className="max-w-xs truncate text-[12px] text-muted">{e.notes}</p> : null}
                  </td>
                  <td className={td}>
                    <span className="inline-flex items-center gap-1.5 text-[13px]">
                      <span className="size-2 rounded-full" style={{ background: e.category.color ?? "#999" }} />
                      {e.category.name}
                    </span>
                  </td>
                  <td className={`${td} text-[13px] text-ink-soft`}>{UNIT[e.unit]}</td>
                  <td className={`${td} text-[13px] text-ink-soft`}>{PAYMENT_METHOD[e.paymentMethod]}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(e.amount, true)}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    {!deleted ? (
                      <ExpenseButton
                        categories={cats.filter((c) => c.isActive || c.id === e.categoryId)}
                        expense={{ id: e.id, title: e.title, categoryId: e.categoryId, amount: toNum(e.amount), date: isoDate(e.date), paymentMethod: e.paymentMethod, unit: e.unit, recurrence: e.recurrence, notes: e.notes, receiptKey: e.receiptKey }}
                      />
                    ) : null}
                    <ActionButton action={deleteExpenseAction} fields={{ id: e.id }} confirm={deleted ? "Restore this expense?" : `Delete "${e.title}"? It stays in the Deleted tab for the audit trail.`} variant="ghost">
                      {deleted ? "Restore" : "Delete"}
                    </ActionButton>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title="By category">
          <RankBars data={byCat} />
        </Panel>
      </div>
    </>
  );
}
