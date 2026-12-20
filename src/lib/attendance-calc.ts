// Attendance calculations (pure; unit-tested).

export type AttendanceInput = {
  status: string;
  checkIn: string | null; // "HH:MM"
  checkOut: string | null;
  breakMinutes: number | null;
  shiftStart: string; // "HH:MM"
  graceMinutes: number;
  standardHours: number;
};

export type AttendanceResult =
  | { ok: true; hours: number | null; isLate: boolean; lateMinutes: number | null; overtimeHours: number | null }
  | { ok: false; error: string };

const toMin = (t: string) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

const WORKING = new Set(["PRESENT", "HALF_DAY"]);

export function computeAttendance(i: AttendanceInput): AttendanceResult {
  const working = WORKING.has(i.status);
  if (!working) {
    // Leave, absence, week off, holiday: times are not meaningful.
    return { ok: true, hours: null, isLate: false, lateMinutes: null, overtimeHours: null };
  }
  const inMin = i.checkIn ? toMin(i.checkIn) : null;
  const outMin = i.checkOut ? toMin(i.checkOut) : null;
  if (Number.isNaN(inMin) || Number.isNaN(outMin)) return { ok: false, error: "Use 24-hour time like 09:30." };
  if (outMin !== null && inMin === null) return { ok: false, error: "Add a check-in time before the check-out time." };
  if (inMin !== null && outMin !== null && outMin <= inMin) return { ok: false, error: "Check-out must be after check-in (same day)." };

  const brk = Math.max(0, i.breakMinutes ?? 0);
  let hours: number | null = null;
  if (inMin !== null && outMin !== null) {
    const worked = outMin - inMin - brk;
    if (worked <= 0) return { ok: false, error: "Break is longer than the time worked." };
    hours = Math.round((worked / 60) * 100) / 100;
  }

  let isLate = false;
  let lateMinutes: number | null = null;
  const start = toMin(i.shiftStart);
  if (inMin !== null && !Number.isNaN(start) && i.status === "PRESENT") {
    const diff = inMin - start;
    if (diff > i.graceMinutes) {
      isLate = true;
      lateMinutes = diff;
    }
  }

  const overtimeHours = hours !== null && i.status === "PRESENT" && hours > i.standardHours ? Math.round((hours - i.standardHours) * 100) / 100 : null;
  return { ok: true, hours, isLate, lateMinutes, overtimeHours };
}
