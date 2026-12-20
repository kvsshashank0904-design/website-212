import Link from "next/link";
import { notFound } from "next/navigation";
import { Paperclip, Phone, UserRound } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { suggestWage } from "@/lib/payroll";
import { addDays, dateOnly, daysInMonth, fmtDateTime, fmtDay, isoDate, monthEnd, rupees, telHref, toNum, todayISO } from "@/lib/format";
import { ATTENDANCE, PAYMENT_METHOD, WAGE_TYPE, WORKER_LOG } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, td, Note } from "@/components/admin/parts";
import { Badge, buttonClass, cx } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { WorkerButton } from "../worker-form";
import { LogForm, SalaryForm } from "./staff-forms";
import { deleteSalaryAction, deleteWorkerLogAction } from "../actions";

export const metadata = { title: "Staff member" };

export default async function WorkerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { m } = await searchParams;
  const today = todayISO();
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  const mStart = `${month}-01`;
  const mEnd = monthEnd(mStart);

  const [w, s] = await Promise.all([
    db.worker.findUnique({
      where: { id },
      include: {
        photo: { select: { url: true, thumbUrl: true } },
        attendance: { where: { date: { gte: dateOnly(mStart), lte: dateOnly(mEnd) } }, orderBy: { date: "asc" } },
        logs: { orderBy: { date: "desc" }, take: 100, include: { createdBy: { select: { name: true } } } },
        payments: { orderBy: { periodStart: "desc" }, take: 36 },
        wageHistory: { orderBy: { effectiveFrom: "desc" } },
      },
    }),
    getSettings(),
  ]);
  if (!w) notFound();
  const sug = suggestWage(w, w.attendance, s, mStart);
  const byDate = new Map(w.attendance.map((a) => [isoDate(a.date), a]));
  const firstDow = dateOnly(mStart).getUTCDay();
  const prevM = addDays(mStart, -1).slice(0, 7);
  const nextM = addDays(mEnd, 1).slice(0, 7);
  const paidThisMonth = w.payments.filter((p) => isoDate(p.periodStart).slice(0, 7) === month).reduce((t, p) => t + toNum(p.amount), 0);

  return (
    <>
      <PageHeader
        back={{ href: "/admin/staff", label: "Staff" }}
        title={w.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {w.employeeCode ? <span className="font-semibold">{w.employeeCode} ·</span> : null}
            {w.role}
            {w.department ? <span>· {w.department}</span> : null}
            {w.joiningDate ? <span>· joined {fmtDay(w.joiningDate)}</span> : null}
            {!w.isActive ? <Badge tone="red">Inactive</Badge> : null}
            {w.isPublic ? <Badge tone="green">On website</Badge> : null}
          </span>
        }
        actions={
          <>
            {w.phone ? (
              <a href={telHref(w.phone)} className={buttonClass("secondary")}>
                <Phone className="size-4" /> {w.phone}
              </a>
            ) : null}
            <WorkerButton
              worker={{
                id: w.id,
                name: w.name,
                role: w.role,
                phone: w.phone,
                joiningDate: isoDate(w.joiningDate),
                wageType: w.wageType,
                wageRate: toNum(w.wageRate),
                emergencyContact: w.emergencyContact,
                email: w.email,
                employeeCode: w.employeeCode,
                department: w.department,
                shiftStart: w.shiftStart,
                notes: w.notes,
                isActive: w.isActive,
                isPublic: w.isPublic,
                publicTitle: w.publicTitle,
                publicBio: w.publicBio,
                sortOrder: w.sortOrder,
                photo: w.photo?.thumbUrl ?? w.photo?.url ?? null,
              }}
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <div className="aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-cream">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {w.photo ? <img src={w.photo.url} alt={w.name} className="size-full object-cover" /> : <UserRound className="mx-auto mt-20 size-16 text-sand" />}
          </div>
          <Panel title="Details">
            <dl className="space-y-2 text-[13.5px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">Pay</dt><dd className="text-right font-semibold">{toNum(w.wageRate) ? `${rupees(w.wageRate)} · ${WAGE_TYPE[w.wageType]}` : "Not set"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Emergency</dt><dd className="text-right">{w.emergencyContact ?? "—"}</dd></div>
            </dl>
            {w.notes ? <p className="mt-3 rounded-xl bg-cream/60 p-3 text-[13px] text-ink-soft">{w.notes}</p> : null}
          </Panel>
          {w.wageHistory.length ? (
            <Panel title="Wage history">
              <ul className="space-y-1.5 text-[13px]">
                {w.wageHistory.map((h) => (
                  <li key={h.id} className="flex justify-between">
                    <span className="text-muted">from {fmtDay(h.effectiveFrom)}</span>
                    <span className="font-medium">{rupees(h.wageRate)} {h.wageType.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <Panel
            title={`Attendance · ${new Date(`${mStart}T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}`}
            action={
              <div className="flex gap-1 text-[13px] font-semibold">
                <Link href={`?m=${prevM}`} className="rounded-lg px-2 py-1 hover:bg-cream">← {prevM.slice(5)}</Link>
                <Link href={`?m=${nextM}`} className="rounded-lg px-2 py-1 hover:bg-cream">{nextM.slice(5)} →</Link>
              </div>
            }
          >
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {Array.from({ length: firstDow }).map((_, i) => (
                <span key={`e${i}`} />
              ))}
              {Array.from({ length: daysInMonth(mStart) }).map((_, i) => {
                const iso = `${month}-${String(i + 1).padStart(2, "0")}`;
                const a = byDate.get(iso);
                const tone = a ? ATTENDANCE[a.status].tone : null;
                return (
                  <div
                    key={iso}
                    title={a ? `${ATTENDANCE[a.status].label}${a.checkIn ? ` ${a.checkIn}–${a.checkOut ?? ""}` : ""}${a.notes ? ` · ${a.notes}` : ""}` : "Not marked"}
                    className={cx(
                      "flex aspect-square flex-col items-center justify-center rounded-lg text-[12px]",
                      tone === "green" && "bg-leaf-soft text-leaf",
                      tone === "red" && "bg-danger-soft text-danger",
                      tone === "amber" && "bg-saffron-soft text-[#8a5a12]",
                      tone === "blue" && "bg-[#e3ecf6] text-[#2f5d8a]",
                      tone === "neutral" && "bg-cream text-muted",
                      !a && (iso > today ? "text-sand" : "border border-dashed border-line text-muted"),
                    )}
                  >
                    <span className="font-semibold">{i + 1}</span>
                    {a ? <span className="text-[10px] font-bold">{ATTENDANCE[a.status].short}</span> : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-[12.5px]">
              <Badge tone="green">Present {sug.present}</Badge>
              <Badge tone="amber">Half-day {sug.half}</Badge>
              <Badge tone="red">Absent {sug.absent}</Badge>
              <Badge tone="blue">Leave {sug.leave}</Badge>
              <Badge>Holiday/off {sug.holidays}</Badge>
              {sug.hours ? <Badge>{sug.hours} hours</Badge> : null}
              <Link href={`/admin/attendance?date=${today}`} className="ml-auto font-semibold text-terracotta hover:underline">Mark attendance →</Link>
            </div>
          </Panel>

          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="Salary for this month">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Suggested" value={rupees(sug.suggested)} sub={sug.explanation} />
                <Stat label="Recorded this month" value={rupees(paidThisMonth)} />
              </div>
              <div className="mt-3">
                <Note>The suggestion uses only your Settings → Payroll rules (half-day = {toNum(s.payrollHalfDayFactor)} day, paid leave {s.payrollPaidLeave ? "on" : "off"}, holidays/week-offs paid {s.payrollHolidayPaid ? "on" : "off"}). Advances, deductions, bonuses and overtime go on the <Link href="/admin/payroll" className="font-semibold text-terracotta">Payroll</Link> page, which shows the full monthly statement.</Note>
              </div>
              <div className="mt-4 border-t border-line pt-4">
                <SalaryForm workerId={w.id} periodStart={mStart} periodEnd={mEnd} suggested={sug.suggested} />
              </div>
            </Panel>

            <Panel title="Add a note / incident">
              <LogForm workerId={w.id} />
              <p className="mt-3 text-[12px] text-muted">Private business records — visible only to the owner. Keep notes factual.</p>
            </Panel>
          </div>

          <Panel title="Payment history" padded={false} action={<a href={`/admin/export/salaries?from=2000-01-01&to=${today}`} className="text-[13px] font-semibold text-terracotta">CSV</a>}>
            {w.payments.length === 0 ? (
              <p className="px-5 py-6 text-center text-[13.5px] text-muted">No payments recorded.</p>
            ) : (
              <Table head={["Period", "Paid", "Suggested", "Status", "Method", "Paid on", ""]}>
                {w.payments.map((p) => (
                  <tr key={p.id}>
                    <td className={`${td} whitespace-nowrap`}>{fmtDay(p.periodStart, { day: "numeric", month: "short" })} – {fmtDay(p.periodEnd, { day: "numeric", month: "short", year: "2-digit" })}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{rupees(p.amount)}</td>
                    <td className={`${td} tabular-nums text-muted`}>{p.calculatedAmount ? rupees(p.calculatedAmount) : "—"}</td>
                    <td className={td}>
                      <Badge tone={p.status === "PAID" ? "green" : p.status === "PARTIAL" ? "amber" : "red"}>{p.status.toLowerCase()}</Badge>
                    </td>
                    <td className={`${td} text-ink-soft`}>{PAYMENT_METHOD[p.method]}</td>
                    <td className={`${td} text-ink-soft`}>{p.paidOn ? fmtDay(p.paidOn) : "—"}</td>
                    <td className={td}>
                      <ActionButton action={deleteSalaryAction} fields={{ id: p.id }} confirm="Delete this salary record?" variant="ghost">
                        Delete
                      </ActionButton>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel title={`Notes & work history (${w.logs.length})`} padded={false}>
            {w.logs.length === 0 ? (
              <p className="px-5 py-6 text-center text-[13.5px] text-muted">No notes yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {w.logs.map((l) => (
                  <li key={l.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={WORKER_LOG[l.type].tone}>{WORKER_LOG[l.type].label}</Badge>
                      <span className="text-[13px] font-semibold">{fmtDay(l.date)}</span>
                      <span className="text-[12px] text-muted">by {l.createdBy?.name ?? "—"} · {fmtDateTime(l.createdAt)}</span>
                      {l.attachmentKey ? (
                        <a href={`/admin/files/${l.attachmentKey}`} target="_blank" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-terracotta">
                          <Paperclip className="size-3.5" /> attachment
                        </a>
                      ) : null}
                      <span className="ml-auto">
                        <ActionButton action={deleteWorkerLogAction} fields={{ id: l.id }} confirm="Delete this note? A record stays in the activity log." variant="ghost">
                          Delete
                        </ActionButton>
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-[14px] text-ink-soft">{l.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
