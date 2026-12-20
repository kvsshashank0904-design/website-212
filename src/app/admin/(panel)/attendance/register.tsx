"use client";

import { useState } from "react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Button, Input, cx } from "@/components/ui";
import { checkInAction, checkOutAction, saveAttendanceAction } from "./actions";

export type RegisterRow = {
  id: string;
  name: string;
  role: string;
  status: string;
  checkIn: string;
  checkOut: string;
  breakMinutes: string;
  notes: string;
  isLate: boolean;
  lateMinutes: number;
  hours: number | null;
  overtime: number | null;
  saved: boolean;
  /** Reason the row can't be marked (joined later / inactive). */
  locked: string | null;
};

const OPTS = [
  ["PRESENT", "Present", "bg-leaf text-white"],
  ["HALF_DAY", "Half", "bg-saffron text-ink"],
  ["ABSENT", "Absent", "bg-danger text-white"],
  ["LEAVE", "Leave", "bg-[#2f5d8a] text-white"],
  ["WEEK_OFF", "Off", "bg-ink-soft text-white"],
  ["HOLIDAY", "Holiday", "bg-ink-soft text-white"],
] as const;

/**
 * Daily register. The parent renders it with key={date}, so switching dates always
 * starts from that day's saved records (the old bug carried one day's marks to the next).
 */
export function Register({ date, isToday, isAdmin, workers }: { date: string; isToday: boolean; isAdmin: boolean; workers: RegisterRow[] }) {
  const [rows, setRows] = useState(workers);
  const set = (id: string, patch: Partial<RegisterRow>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const unmarked = rows.filter((r) => !r.status && !r.locked).length;
  const editable = isAdmin || isToday;
  // Mirrors the server rule: on today, filling blanks is fine; overwriting a saved value
  // (or any change on a past day) is a correction that needs a reason.
  const FIELDS = ["status", "checkIn", "checkOut", "breakMinutes", "notes"] as const;
  const needsReason =
    isAdmin &&
    rows.some((r) => {
      const o = workers.find((w) => w.id === r.id)!;
      if (!o.saved) return false;
      return FIELDS.some((k) => o[k] !== r[k] && (!isToday || o[k] !== ""));
    });

  if (!editable)
    return <p className="rounded-2xl border border-line bg-paper p-5 text-[14px] text-muted">Only the owner can change attendance for past days.</p>;

  return (
    <ActionForm action={saveAttendanceAction} reset={false}>
      <input type="hidden" name="date" value={date} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setRows((r) => r.map((x) => (x.status || x.locked ? x : { ...x, status: "PRESENT" })))}>
          Mark unmarked as present
        </Button>
        <span className="text-[13px] text-muted">{unmarked ? `${unmarked} not marked` : "Everyone marked"}</span>
      </div>
      <div className="divide-y divide-line rounded-2xl border border-line bg-paper">
        {rows.map((r) => {
          const working = r.status === "PRESENT" || r.status === "HALF_DAY";
          return (
            <div key={r.id} className={cx("grid gap-3 px-4 py-3 lg:grid-cols-[190px_1fr_auto] lg:items-center", r.locked && "opacity-60")}>
              <input type="hidden" name="workerId" value={r.id} />
              <input type="hidden" name={`status_${r.id}`} value={r.status} />
              <div>
                <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                  {r.name}
                  {r.isLate ? <Badge tone="amber">Late {r.lateMinutes}m</Badge> : null}
                  {r.overtime ? <Badge tone="blue">OT {r.overtime}h</Badge> : null}
                </p>
                <p className="text-[12.5px] text-muted">
                  {r.role}
                  {r.hours !== null ? ` · ${r.hours} h` : ""}
                  {r.locked ? ` · ${r.locked}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {OPTS.map(([v, l, on]) => (
                  <button
                    key={v}
                    type="button"
                    disabled={!!r.locked}
                    onClick={() => set(r.id, { status: r.status === v ? "" : v })}
                    aria-pressed={r.status === v}
                    className={cx("rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition disabled:cursor-not-allowed", r.status === v ? on : "bg-cream text-ink-soft hover:bg-sand")}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1 text-[12px] text-muted">
                  In
                  <Input type="time" name={`in_${r.id}`} value={r.checkIn} onChange={(e) => set(r.id, { checkIn: e.target.value })} className="h-9 w-[104px] px-2 text-[13px]" disabled={!working} />
                </label>
                <label className="flex items-center gap-1 text-[12px] text-muted">
                  Out
                  <Input type="time" name={`out_${r.id}`} value={r.checkOut} onChange={(e) => set(r.id, { checkOut: e.target.value })} className="h-9 w-[104px] px-2 text-[13px]" disabled={!working} />
                </label>
                <label className="flex items-center gap-1 text-[12px] text-muted">
                  Break
                  <Input type="number" min="0" max="600" name={`break_${r.id}`} value={r.breakMinutes} onChange={(e) => set(r.id, { breakMinutes: e.target.value })} placeholder="min" className="h-9 w-[64px] px-2 text-[13px]" disabled={!working} />
                </label>
                <Input name={`notes_${r.id}`} value={r.notes} onChange={(e) => set(r.id, { notes: e.target.value })} placeholder="Note" className="h-9 w-36 text-[13px]" />
                {isToday && !r.locked ? (
                  !workers.find((w) => w.id === r.id)?.checkIn ? (
                    <ActionButton action={checkInAction} fields={{ workerId: r.id }} variant="secondary">
                      Check in now
                    </ActionButton>
                  ) : !workers.find((w) => w.id === r.id)?.checkOut ? (
                    <ActionButton action={checkOutAction} fields={{ workerId: r.id }} variant="secondary">
                      Check out now
                    </ActionButton>
                  ) : null
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sticky bottom-4 mt-4 flex flex-wrap items-end justify-end gap-3 rounded-2xl">
        {isAdmin ? (
          <label className={cx("flex-1 text-[12.5px]", needsReason ? "text-ink" : "text-muted")}>
            Reason for changes {needsReason ? <span className="font-semibold text-danger">(required — you are correcting saved entries)</span> : "(needed when correcting saved entries)"}
            <Input name="reason" placeholder="e.g. Forgot to mark check-out; confirmed with staff" className="mt-1 h-10 bg-paper" maxLength={300} />
          </label>
        ) : null}
        <SubmitButton size="lg" className="shadow-lift">
          Save attendance
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
