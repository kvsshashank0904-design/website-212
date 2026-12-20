import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, fmtDay, rupees, toNum, todayISO } from "@/lib/format";
import { ADJUSTMENT } from "@/lib/labels";
import { getPayrollMonth } from "@/lib/payroll-data";
import { Note, PageHeader, Panel, Stat, Table, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass, cx } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { AdjustmentDialog } from "./adjustment-form";
import { deleteAdjustmentAction } from "./actions";

export const metadata = { title: "Payroll" };

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) && sp.m <= today.slice(0, 7) ? sp.m : today.slice(0, 7);
  const { settings: s, start, end, rows } = await getPayrollMonth(month);
  const adjustments = await db.salaryAdjustment.findMany({ where: { month: new Date(`${start}T00:00:00Z`) }, orderBy: { date: "desc" }, include: { worker: { select: { name: true } } } });
  const tot = rows.reduce((a, r) => ({ net: a.net + r.st.net, paid: a.paid + r.st.paid, pending: a.pending + r.st.pending, advances: a.advances + r.st.advances }), { net: 0, paid: 0, pending: 0, advances: 0 });
  const prev = addDays(start, -1).slice(0, 7);
  const next = addDays(end, 1).slice(0, 7);
  const label = new Date(`${start}T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title="Payroll"
        description="Monthly salary statements from attendance, plus advances, deductions, bonuses and overtime you approve here. Nothing is deducted automatically unless you switch it on in Settings."
        actions={<AdjustmentDialog workers={rows.map((r) => ({ id: r.worker.id, name: r.worker.name }))} month={month} today={today} />}
      />
      <div className="mb-4 flex items-center gap-2">
        <Link href={`/admin/payroll?m=${prev}`} className={buttonClass("secondary", "sm")}>
          ←
        </Link>
        <span className="text-[15px] font-bold">{label}</span>
        {next <= today.slice(0, 7) ? (
          <Link href={`/admin/payroll?m=${next}`} className={buttonClass("secondary", "sm")}>
            →
          </Link>
        ) : null}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Net payable" value={rupees(tot.net)} sub={`${rows.length} staff`} />
        <Stat label="Paid" value={rupees(tot.paid)} tone="good" />
        <Stat label="Pending" value={rupees(tot.pending)} tone={tot.pending ? "warn" : undefined} />
        <Stat label="Advances given" value={rupees(tot.advances)} sub="Recovered from this month" />
      </div>
      <div className="mb-5">
        <Note>
          Rules in use: monthly salaries {s.payrollProrateAbsences ? "are reduced for unpaid days" : "are paid in full (absences not deducted)"}; half-day = {toNum(s.payrollHalfDayFactor)} day; paid leave {s.payrollPaidLeave ? "on" : "off"}; holidays/week-offs paid {s.payrollHolidayPaid ? "on" : "off"}; overtime from attendance {s.overtimeEnabled ? `paid at ${toNum(s.overtimeRateMultiplier)}×` : "not paid"}. Change these in{" "}
          <Link href="/admin/settings" className="font-semibold text-terracotta">
            Settings
          </Link>
          . To pay someone, open their statement or profile and record the payment.
        </Note>
      </div>
      <Panel padded={false}>
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No staff for this month" />
          </div>
        ) : (
          <Table head={["Staff", "Days", "Base pay", "Overtime", "Bonus", "Deductions", "Advances", "Net", "Paid", "Pending", ""]}>
            {rows.map(({ worker: w, st }) => (
              <tr key={w.id} className="hover:bg-cream/40">
                <td className={td}>
                  <Link href={`/admin/staff/${w.id}`} className="font-semibold hover:underline">
                    {w.name}
                  </Link>
                  <p className="text-[12px] text-muted">
                    {w.wageType === "MONTHLY" ? "Monthly" : w.wageType === "DAILY" ? "Daily" : "Hourly"} · {rupees(w.wageRate)}
                  </p>
                </td>
                <td className={cx(td, "whitespace-nowrap text-[12.5px] tabular-nums")} title={st.explanation}>
                  {st.paidDays} paid
                  {st.absent ? <span className="text-danger"> · {st.absent} A</span> : null}
                </td>
                <td className={cx(td, "tabular-nums")}>{rupees(st.suggested)}</td>
                <td className={cx(td, "tabular-nums")}>{st.overtimePay + st.manualOvertime ? rupees(st.overtimePay + st.manualOvertime) : "—"}</td>
                <td className={cx(td, "tabular-nums")}>{st.bonus ? rupees(st.bonus) : "—"}</td>
                <td className={cx(td, "tabular-nums text-danger")}>{st.deductions ? `−${rupees(st.deductions)}` : "—"}</td>
                <td className={cx(td, "tabular-nums text-danger")}>{st.advances ? `−${rupees(st.advances)}` : "—"}</td>
                <td className={cx(td, "font-bold tabular-nums")}>{rupees(st.net)}</td>
                <td className={cx(td, "tabular-nums text-leaf")}>{st.paid ? rupees(st.paid) : "—"}</td>
                <td className={td}>{st.pending ? <Badge tone="amber">{rupees(st.pending)}</Badge> : st.net ? <Badge tone="green">Settled</Badge> : "—"}</td>
                <td className={td}>
                  <Link href={`/admin/payroll/${w.id}?m=${month}`} className="whitespace-nowrap text-[13px] font-semibold text-terracotta hover:underline">
                    Statement
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title={`Adjustments · ${label}`} className="mt-6" padded={false}>
        {adjustments.length === 0 ? (
          <p className="px-5 py-6 text-[13.5px] text-muted">No advances, deductions, bonuses or overtime entered for this month.</p>
        ) : (
          <ul className="divide-y divide-line text-[14px]">
            {adjustments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <Badge tone={ADJUSTMENT[a.type].tone}>{ADJUSTMENT[a.type].label}</Badge>
                <span className="font-semibold">{a.worker.name}</span>
                <span className="tabular-nums">{rupees(a.amount)}</span>
                <span className="text-[12.5px] text-muted">
                  {fmtDay(a.date, { day: "numeric", month: "short" })}
                  {a.note ? ` · ${a.note}` : ""}
                </span>
                <span className="ml-auto">
                  <ActionButton action={deleteAdjustmentAction} fields={{ id: a.id }} confirm="Remove this entry?" variant="ghost">
                    Remove
                  </ActionButton>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
