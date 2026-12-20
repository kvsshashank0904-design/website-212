import { describe, expect, it } from "vitest";
import { computeTotals } from "@/lib/pricing";
import { canTransition, defaultRestockOnCancel, nextStatuses, reachesStage } from "@/lib/order-rules";
import { computeAttendance } from "@/lib/attendance-calc";
import { daysLeft, effectiveStatus, endDateFor, subscriptionBalance } from "@/lib/mess-calc";
import { monthlyStatement, suggestWage, type PayrollRules } from "@/lib/payroll";

describe("order totals", () => {
  it("handles no tax", () => {
    expect(computeTotals(500, 50, 0, true)).toMatchObject({ total: 450, taxAmount: 0 });
  });
  it("shows tax already included in menu prices", () => {
    const t = computeTotals(1050, 0, 5, true);
    expect(t.total).toBe(1050);
    expect(t.taxAmount).toBe(50);
  });
  it("adds exclusive tax on the discounted amount", () => {
    const t = computeTotals(1000, 100, 5, false);
    expect(t.taxAmount).toBe(45);
    expect(t.total).toBe(945);
  });
  it("caps a discount at the subtotal", () => {
    expect(computeTotals(100, 250, 0, true).total).toBe(0);
  });
});

describe("order status flow", () => {
  it("moves forward only", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("READY", "SERVED")).toBe(true);
    expect(canTransition("COMPLETED", "PREPARING")).toBe(false);
    expect(canTransition("PREPARING", "PENDING")).toBe(false);
  });
  it("allows cancelling until the order is finished", () => {
    expect(canTransition("PREPARING", "CANCELLED")).toBe(true);
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "CANCELLED")).toBe(false);
    expect(nextStatuses("COMPLETED")).toEqual([]);
  });
  it("deducts stock exactly once the configured stage is reached", () => {
    expect(reachesStage("CONFIRMED", "PREPARING")).toBe(false);
    expect(reachesStage("PREPARING", "PREPARING")).toBe(true);
    expect(reachesStage("SERVED", "PREPARING")).toBe(true);
    expect(reachesStage("CANCELLED", "PREPARING")).toBe(false);
  });
  it("defaults to putting stock back only if food wasn't started", () => {
    expect(defaultRestockOnCancel("CONFIRMED")).toBe(true);
    expect(defaultRestockOnCancel("READY")).toBe(false);
  });
});

describe("attendance", () => {
  const rules = { shiftStart: "09:00", graceMinutes: 15, standardHours: 9 };
  it("computes hours, lateness and overtime", () => {
    const r = computeAttendance({ status: "PRESENT", checkIn: "09:20", checkOut: "20:20", breakMinutes: 60, ...rules });
    expect(r).toEqual({ ok: true, hours: 10, isLate: true, lateMinutes: 20, overtimeHours: 1 });
  });
  it("respects the grace period", () => {
    const r = computeAttendance({ status: "PRESENT", checkIn: "09:15", checkOut: null, breakMinutes: null, ...rules });
    expect(r.ok && r.isLate).toBe(false);
  });
  it("rejects check-out before check-in, and check-out without check-in", () => {
    expect(computeAttendance({ status: "PRESENT", checkIn: "18:00", checkOut: "09:00", breakMinutes: 0, ...rules }).ok).toBe(false);
    expect(computeAttendance({ status: "PRESENT", checkIn: null, checkOut: "18:00", breakMinutes: 0, ...rules }).ok).toBe(false);
  });
  it("rejects a break longer than the shift", () => {
    expect(computeAttendance({ status: "PRESENT", checkIn: "09:00", checkOut: "10:00", breakMinutes: 90, ...rules }).ok).toBe(false);
  });
  it("ignores times for leave / absence", () => {
    expect(computeAttendance({ status: "LEAVE", checkIn: "09:00", checkOut: "08:00", breakMinutes: 0, ...rules })).toMatchObject({ ok: true, hours: null });
  });
});

describe("mess subscriptions", () => {
  it("pending = fee − (payments − refunds), partial payments add up (₹3,000 example)", () => {
    expect(subscriptionBalance(3000, [{ type: "PAYMENT", amount: 1000 }])).toMatchObject({ paid: 1000, pending: 2000, state: "PARTIAL" });
    expect(subscriptionBalance(3000, [{ type: "PAYMENT", amount: 1000 }, { type: "PAYMENT", amount: 2000 }])).toMatchObject({ pending: 0, state: "PAID" });
    expect(subscriptionBalance(3000, [])).toMatchObject({ pending: 3000, state: "UNPAID" });
  });
  it("tracks refunds", () => {
    expect(subscriptionBalance(3000, [{ type: "PAYMENT", amount: 3000 }, { type: "REFUND", amount: 3000 }])).toMatchObject({ net: 0, state: "REFUNDED" });
    expect(subscriptionBalance(3000, [{ type: "PAYMENT", amount: 3000 }, { type: "REFUND", amount: 500 }])).toMatchObject({ net: 2500, pending: 500 });
  });
  it("end date is inclusive", () => {
    expect(endDateFor("2026-01-01", 30)).toBe("2026-01-30");
    expect(endDateFor("2026-12-18", 1)).toBe("2026-12-18");
  });
  it("expires after the end date and knows upcoming plans", () => {
    expect(effectiveStatus("ACTIVE", "2026-12-01", "2026-12-30", "2026-12-18")).toBe("ACTIVE");
    expect(effectiveStatus("ACTIVE", "2026-12-01", "2026-12-17", "2026-12-18")).toBe("EXPIRED");
    expect(effectiveStatus("ACTIVE", "2026-12-20", "2027-01-18", "2026-12-18")).toBe("UPCOMING");
    expect(effectiveStatus("PENDING", "2026-12-20", "2027-01-18", "2026-12-18")).toBe("PENDING");
    expect(effectiveStatus("CANCELLED", "2026-12-01", "2026-12-30", "2026-12-18")).toBe("CANCELLED");
    expect(daysLeft("2026-12-30", "2026-12-18")).toBe(12);
  });
});

describe("payroll", () => {
  const rules: PayrollRules = { payrollMonthlyBasis: "FIXED_30", payrollHalfDayFactor: 0.5, payrollPaidLeave: false, payrollHolidayPaid: true, payrollProrateAbsences: false, overtimeEnabled: false, overtimeRateMultiplier: 1.5, standardShiftHours: 9 };
  const month = [...Array(20).fill({ status: "PRESENT", hours: 9 }), ...Array(4).fill({ status: "WEEK_OFF", hours: null }), { status: "HALF_DAY", hours: 4 }, ...Array(5).fill({ status: "ABSENT", hours: null })];
  const worker = { wageType: "MONTHLY" as const, wageRate: 15000 };

  it("does NOT deduct absences from a monthly salary unless the owner switches it on", () => {
    expect(suggestWage(worker, month, rules, "2026-11-01").suggested).toBe(15000);
  });
  it("prorates only when configured", () => {
    // 20 + 4 paid week-offs + 0.5 = 24.5 days × 500
    expect(suggestWage(worker, month, { ...rules, payrollProrateAbsences: true }, "2026-11-01").suggested).toBe(12250);
  });
  it("pays daily wages for paid days and hourly wages for hours", () => {
    expect(suggestWage({ wageType: "DAILY", wageRate: 600 }, month, rules, "2026-11-01").suggested).toBe(600 * 24.5);
    expect(suggestWage({ wageType: "HOURLY", wageRate: 100 }, month, rules, "2026-11-01").suggested).toBe(100 * 184);
  });
  it("pays overtime only when enabled", () => {
    const ot = [{ status: "PRESENT", hours: 11, overtimeHours: 2 }];
    expect(suggestWage(worker, ot, rules, "2026-11-01").overtimePay).toBe(0);
    // 15000 / 30 / 9 = 55.56/h × 2 h × 1.5
    expect(suggestWage(worker, ot, { ...rules, overtimeEnabled: true }, "2026-11-01").overtimePay).toBe(167);
  });
  it("builds the monthly statement: + bonus − deductions − advances, pending = net − paid", () => {
    const st = monthlyStatement(worker, month, [{ type: "ADVANCE", amount: 2000 }, { type: "BONUS", amount: 500 }, { type: "DEDUCTION", amount: 300 }], 10000, rules, "2026-11-01");
    expect(st.gross).toBe(15500);
    expect(st.net).toBe(13200);
    expect(st.pending).toBe(3200);
  });
});
