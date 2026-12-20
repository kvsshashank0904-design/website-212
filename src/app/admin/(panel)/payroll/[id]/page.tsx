import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getPayrollMonth } from "@/lib/payroll-data";
import { getSettings } from "@/lib/settings";
import { fmtDay, rupees, todayISO } from "@/lib/format";
import { ADJUSTMENT } from "@/lib/labels";
import { PageHeader, Panel } from "@/components/admin/parts";
import { PrintButton } from "@/components/admin/print-button";
import { SalaryForm } from "../../staff/[id]/staff-forms";

export const metadata = { title: "Salary statement" };

export default async function StatementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const today = todayISO();
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : today.slice(0, 7);
  const [{ rows, start, end }, biz] = await Promise.all([getPayrollMonth(month, id), getSettings()]);
  const row = rows[0];
  if (!row) notFound();
  const { worker: w, st } = row;
  const label = new Date(`${start}T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const line = (k: string, v: number, neg = false) => (
    <div className="flex justify-between py-1.5">
      <span>{k}</span>
      <span className="tabular-nums">{neg && v ? "−" : ""}{rupees(v)}</span>
    </div>
  );

  return (
    <>
      <div className="print:hidden">
        <PageHeader back={{ href: `/admin/payroll?m=${month}`, label: "Payroll" }} title={`Salary statement — ${w.name}`} description={label} actions={<PrintButton />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel>
          <div className="mb-4 border-b border-line pb-4">
            <p className="text-lg font-extrabold">{biz.legalName || biz.brandName}</p>
            <p className="text-[13px] text-muted">Salary statement · {label}</p>
            <p className="mt-2 text-[14px]">
              <span className="font-semibold">{w.name}</span>
              {w.employeeCode ? ` · ${w.employeeCode}` : ""} · {w.role}
              {w.department ? ` · ${w.department}` : ""}
            </p>
          </div>
          <div className="mb-3 grid grid-cols-4 gap-2 text-center text-[12.5px]">
            <div className="rounded-lg bg-cream/60 p-2"><b className="block text-[15px]">{st.present}</b>Present</div>
            <div className="rounded-lg bg-cream/60 p-2"><b className="block text-[15px]">{st.half}</b>Half-day</div>
            <div className="rounded-lg bg-cream/60 p-2"><b className="block text-[15px]">{st.leave}</b>Leave</div>
            <div className="rounded-lg bg-cream/60 p-2"><b className="block text-[15px]">{st.absent}</b>Absent</div>
          </div>
          <div className="divide-y divide-line text-[14px]">
            {line("Base pay", st.suggested)}
            <p className="pb-1.5 text-[12px] text-muted">{st.explanation}</p>
            {st.overtimePay ? line(`Overtime (${st.overtimeHours} h from attendance)`, st.overtimePay) : null}
            {st.manualOvertime ? line("Overtime (entered)", st.manualOvertime) : null}
            {st.bonus ? line("Bonus", st.bonus) : null}
            {line("Gross", st.gross)}
            {st.deductions ? line("Deductions", st.deductions, true) : null}
            {st.advances ? line("Advances recovered", st.advances, true) : null}
            <div className="flex justify-between py-2 text-[16px] font-extrabold">
              <span>Net payable</span>
              <span className="tabular-nums">{rupees(st.net)}</span>
            </div>
            {line("Paid", st.paid)}
            <div className="flex justify-between py-2 font-bold">
              <span>Pending</span>
              <span className="tabular-nums">{rupees(st.pending)}</span>
            </div>
          </div>
          {w.adjustments.length ? (
            <div className="mt-4 text-[13px]">
              <p className="mb-1 font-semibold">Adjustments</p>
              {w.adjustments.map((a) => (
                <p key={a.id} className="text-ink-soft">
                  {fmtDay(a.date, { day: "numeric", month: "short" })} · {ADJUSTMENT[a.type].label} {rupees(a.amount)}
                  {a.note ? ` — ${a.note}` : ""}
                </p>
              ))}
            </div>
          ) : null}
          {w.payments.length ? (
            <div className="mt-4 text-[13px]">
              <p className="mb-1 font-semibold">Payments</p>
              {w.payments.map((p) => (
                <p key={p.id} className="text-ink-soft">
                  {p.paidOn ? fmtDay(p.paidOn, { day: "numeric", month: "short" }) : "—"} · {rupees(p.amount)} · {p.method.replace("_", " ").toLowerCase()} · {p.status.toLowerCase()}
                </p>
              ))}
            </div>
          ) : null}
          <p className="mt-6 text-[11.5px] text-muted">Generated {fmtDay(new Date(`${today}T00:00:00Z`))}. No statutory deductions (PF/ESI/TDS) are calculated by this system.</p>
        </Panel>
        <div className="print:hidden">
          <Panel title="Record a payment">
            <SalaryForm workerId={w.id} periodStart={start} periodEnd={end} suggested={st.pending || st.net} />
          </Panel>
        </div>
      </div>
    </>
  );
}
