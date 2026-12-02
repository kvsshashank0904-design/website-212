import type { AttendanceStatus, PayrollBasis, WageType } from "@prisma/client";
import { daysInMonth, toNum } from "./format";

export type PayrollRules = {
  payrollMonthlyBasis: PayrollBasis;
  payrollHalfDayFactor: unknown;
  payrollPaidLeave: boolean;
  payrollHolidayPaid: boolean;
};

export type AttendanceLite = { status: AttendanceStatus; hours: unknown };

/**
 * A *suggested* wage for a period, using only rules the owner configured in Settings.
 * It never applies overtime, fines or statutory deductions. The owner always enters
 * the amount actually paid; the suggestion is stored alongside for reference.
 */
export function suggestWage(
  worker: { wageType: WageType; wageRate: unknown },
  attendance: AttendanceLite[],
  rules: PayrollRules,
  periodStartIso: string,
) {
  const count = (s: AttendanceStatus) => attendance.filter((a) => a.status === s).length;
  const present = count("PRESENT");
  const half = count("HALF_DAY");
  const leave = count("LEAVE");
  const holidays = count("HOLIDAY") + count("WEEK_OFF");
  const absent = count("ABSENT");
  const hours = attendance.reduce((sum, a) => sum + toNum(a.hours as never), 0);
  const factor = toNum(rules.payrollHalfDayFactor as never) || 0.5;

  const paidDays = present + half * factor + (rules.payrollPaidLeave ? leave : 0) + (rules.payrollHolidayPaid ? holidays : 0);
  const rate = toNum(worker.wageRate as never);
  let suggested = 0;
  let explanation = "";

  if (worker.wageType === "MONTHLY") {
    const basis = rules.payrollMonthlyBasis === "FIXED_30" ? 30 : rules.payrollMonthlyBasis === "FIXED_26" ? 26 : daysInMonth(periodStartIso);
    const daily = rate / basis;
    suggested = daily * paidDays;
    explanation = `₹${rate.toLocaleString("en-IN")} ÷ ${basis} days × ${paidDays} paid days`;
  } else if (worker.wageType === "DAILY") {
    suggested = rate * paidDays;
    explanation = `₹${rate.toLocaleString("en-IN")}/day × ${paidDays} paid days`;
  } else {
    suggested = rate * hours;
    explanation = `₹${rate.toLocaleString("en-IN")}/hour × ${hours} recorded hours`;
  }

  return {
    present,
    half,
    leave,
    holidays,
    absent,
    hours: Math.round(hours * 100) / 100,
    paidDays,
    suggested: Math.round(suggested),
    explanation,
  };
}
