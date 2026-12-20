import type { AttendanceStatus, PayrollBasis, WageType } from "@prisma/client";
import { daysInMonth, toNum } from "./format";

export type PayrollRules = {
  payrollMonthlyBasis: PayrollBasis;
  payrollHalfDayFactor: unknown;
  payrollPaidLeave: boolean;
  payrollHolidayPaid: boolean;
  payrollProrateAbsences?: boolean;
  overtimeEnabled?: boolean;
  overtimeRateMultiplier?: unknown;
  standardShiftHours?: unknown;
};

export type AttendanceLite = { status: AttendanceStatus | string; hours: unknown; overtimeHours?: unknown };
export type AdjustmentLite = { type: "ADVANCE" | "DEDUCTION" | "BONUS" | "OVERTIME" | string; amount: unknown };

const r0 = (n: number) => Math.round(n);

function counts(attendance: AttendanceLite[]) {
  const c = (s: string) => attendance.filter((a) => a.status === s).length;
  return {
    present: c("PRESENT"),
    half: c("HALF_DAY"),
    leave: c("LEAVE"),
    holidays: c("HOLIDAY") + c("WEEK_OFF"),
    absent: c("ABSENT"),
    hours: Math.round(attendance.reduce((s, a) => s + toNum(a.hours as never), 0) * 100) / 100,
    overtimeHours: Math.round(attendance.reduce((s, a) => s + toNum(a.overtimeHours as never), 0) * 100) / 100,
  };
}

function basisDays(rules: PayrollRules, periodStartIso: string) {
  return rules.payrollMonthlyBasis === "FIXED_30" ? 30 : rules.payrollMonthlyBasis === "FIXED_26" ? 26 : daysInMonth(periodStartIso);
}

/**
 * Attendance-based pay for a period, using only rules the owner configured in Settings.
 * Monthly salaries are paid in full unless "reduce monthly salary for absences" is on.
 * Overtime is paid only when enabled. No statutory deductions are assumed.
 */
export function suggestWage(worker: { wageType: WageType; wageRate: unknown }, attendance: AttendanceLite[], rules: PayrollRules, periodStartIso: string) {
  const k = counts(attendance);
  const factor = toNum(rules.payrollHalfDayFactor as never) || 0.5;
  const paidDays = k.present + k.half * factor + (rules.payrollPaidLeave ? k.leave : 0) + (rules.payrollHolidayPaid ? k.holidays : 0);
  const rate = toNum(worker.wageRate as never);
  const std = toNum(rules.standardShiftHours as never) || 9;
  let suggested = 0;
  let explanation = "";
  let hourly = 0;

  if (worker.wageType === "MONTHLY") {
    const basis = basisDays(rules, periodStartIso);
    hourly = rate / basis / std;
    if (rules.payrollProrateAbsences) {
      suggested = (rate / basis) * paidDays;
      explanation = `₹${rate.toLocaleString("en-IN")} ÷ ${basis} days × ${paidDays} paid days`;
    } else {
      suggested = rate;
      explanation = `Full monthly salary (absences not deducted — change in Settings → Payroll rules)`;
    }
  } else if (worker.wageType === "DAILY") {
    suggested = rate * paidDays;
    hourly = rate / std;
    explanation = `₹${rate.toLocaleString("en-IN")}/day × ${paidDays} paid days`;
  } else {
    suggested = rate * k.hours;
    hourly = rate;
    explanation = `₹${rate.toLocaleString("en-IN")}/hour × ${k.hours} recorded hours`;
  }

  const overtimePay = rules.overtimeEnabled && k.overtimeHours > 0 ? r0(k.overtimeHours * hourly * (toNum(rules.overtimeRateMultiplier as never) || 1)) : 0;
  return { ...k, paidDays, suggested: r0(suggested), overtimePay, explanation };
}

/** Full monthly statement: attendance pay + overtime + bonuses − deductions − advances, vs. what was paid. */
export function monthlyStatement(
  worker: { wageType: WageType; wageRate: unknown },
  attendance: AttendanceLite[],
  adjustments: AdjustmentLite[],
  paid: number,
  rules: PayrollRules,
  monthStartIso: string,
) {
  const base = suggestWage(worker, attendance, rules, monthStartIso);
  const sum = (t: string) => r0(adjustments.filter((a) => a.type === t).reduce((s, a) => s + toNum(a.amount as never), 0));
  const bonus = sum("BONUS");
  const manualOvertime = sum("OVERTIME");
  const deductions = sum("DEDUCTION");
  const advances = sum("ADVANCE");
  const gross = base.suggested + base.overtimePay + manualOvertime + bonus;
  const net = Math.max(0, gross - deductions - advances);
  return { ...base, bonus, manualOvertime, deductions, advances, gross, net, paid: r0(paid), pending: Math.max(0, net - r0(paid)) };
}
