"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Button, Input, cx } from "@/components/ui";
import { saveAttendanceAction } from "./actions";

type Row = { id: string; name: string; role: string; status: string; checkIn: string; checkOut: string; notes: string };
const OPTS = [
  ["PRESENT", "Present", "bg-leaf text-white"],
  ["HALF_DAY", "Half", "bg-saffron text-ink"],
  ["ABSENT", "Absent", "bg-danger text-white"],
  ["LEAVE", "Leave", "bg-[#2f5d8a] text-white"],
  ["WEEK_OFF", "Off", "bg-ink-soft text-white"],
] as const;

export function Register({ date, workers }: { date: string; workers: Row[] }) {
  const [rows, setRows] = useState(workers);
  const set = (id: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const unmarked = rows.filter((r) => !r.status).length;

  return (
    <ActionForm action={saveAttendanceAction} reset={false} key={date}>
      <input type="hidden" name="date" value={date} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setRows((r) => r.map((x) => (x.status ? x : { ...x, status: "PRESENT" })))}>
          Mark unmarked as present
        </Button>
        <span className="text-[13px] text-muted">{unmarked ? `${unmarked} not marked` : "Everyone marked"}</span>
      </div>
      <div className="divide-y divide-line rounded-2xl border border-line bg-paper">
        {rows.map((r) => (
          <div key={r.id} className="grid gap-3 px-4 py-3 md:grid-cols-[200px_1fr_auto] md:items-center">
            <input type="hidden" name="workerId" value={r.id} />
            <input type="hidden" name={`status_${r.id}`} value={r.status} />
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-[12.5px] text-muted">{r.role}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {OPTS.map(([v, l, on]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => set(r.id, { status: r.status === v ? "" : v })}
                  aria-pressed={r.status === v}
                  className={cx("rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition", r.status === v ? on : "bg-cream text-ink-soft hover:bg-sand")}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-[12px] text-muted">
                In
                <Input type="time" name={`in_${r.id}`} value={r.checkIn} onChange={(e) => set(r.id, { checkIn: e.target.value })} className="h-9 w-[108px] px-2 text-[13px]" disabled={!["PRESENT", "HALF_DAY"].includes(r.status)} />
              </label>
              <label className="flex items-center gap-1 text-[12px] text-muted">
                Out
                <Input type="time" name={`out_${r.id}`} value={r.checkOut} onChange={(e) => set(r.id, { checkOut: e.target.value })} className="h-9 w-[108px] px-2 text-[13px]" disabled={!["PRESENT", "HALF_DAY"].includes(r.status)} />
              </label>
              <Input name={`notes_${r.id}`} value={r.notes} onChange={(e) => set(r.id, { notes: e.target.value })} placeholder="Note" className="h-9 w-40 text-[13px]" />
            </div>
          </div>
        ))}
      </div>
      <div className="sticky bottom-4 mt-4 flex justify-end">
        <SubmitButton size="lg" className="shadow-lift">
          Save attendance
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
