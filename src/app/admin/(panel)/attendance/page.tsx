import Link from "next/link";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { addDays, dateOnly, daysInMonth, fmtDateTime, fmtDay, isoDate, monthEnd, toNum, todayISO } from "@/lib/format";
import { ATTENDANCE } from "@/lib/labels";
import { PageHeader, Panel, Stat, Tabs } from "@/components/admin/parts";
import { EmptyState, buttonClass, cx } from "@/components/ui";
import { Register } from "./register";

export const metadata = { title: "Attendance" };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string; view?: string; m?: string; worker?: string }> }) {
  const user = await requirePermission("attendance");
  const sp = await searchParams;
  const today = todayISO();
  const view = sp.view === "month" ? "month" : "day";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today ? sp.date : today;
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : today.slice(0, 7);

  const workers = await db.worker.findMany({ where: { isActive: true, ...(sp.worker ? { id: sp.worker } : {}) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, role: true } });

  const header = (
    <PageHeader
      title="Attendance"
      description="Who came to work, and when. Late arrival uses each person's shift start (or the default in Settings). Changes to saved entries need a reason and are logged with the original values."
      actions={
        user.role === "ADMIN" ? (
          <a href={`/admin/export/attendance?from=${month}-01&to=${monthEnd(`${month}-01`)}`} className={buttonClass("secondary")}>
            <Download className="size-4" /> CSV
          </a>
        ) : null
      }
    />
  );
  const tabs = (
    <Tabs
      active={view}
      tabs={[
        { key: "day", label: "Daily register", href: `/admin/attendance?date=${date}` },
        { key: "month", label: "Monthly view", href: `/admin/attendance?view=month&m=${month}` },
      ]}
    />
  );

  if (workers.length === 0)
    return (
      <>
        {header}
        <EmptyState title="No active staff" action={user.role === "ADMIN" ? <Link href="/admin/staff" className={buttonClass()}>Add staff</Link> : null}>
          Add workers in Staff first.
        </EmptyState>
      </>
    );

  if (view === "day") {
    const [records, corrections] = await Promise.all([
      db.attendance.findMany({ where: { date: dateOnly(date) }, include: { worker: { select: { id: true, name: true, role: true, isActive: true, joiningDate: true, sortOrder: true } } } }),
      db.attendanceCorrection.findMany({ where: { date: dateOnly(date) }, orderBy: { createdAt: "desc" }, include: { worker: { select: { name: true } }, correctedBy: { select: { name: true } } } }),
    ]);
    // Active staff, plus anyone since deactivated who has a record that day (history must stay visible).
    const roster = [...workers.map((w) => ({ ...w, isActive: true })), ...records.filter((r) => !workers.some((w) => w.id === r.worker.id)).map((r) => ({ ...r.worker }))];
    const joined = await db.worker.findMany({ where: { id: { in: roster.map((w) => w.id) } }, select: { id: true, joiningDate: true } });
    const rows = roster.map((w) => {
      const r = records.find((x) => x.workerId === w.id);
      const j = joined.find((x) => x.id === w.id)?.joiningDate;
      const locked = !r && j && date < isoDate(j) ? `joined ${fmtDay(j, { day: "numeric", month: "short" })}` : !r && !w.isActive ? "inactive" : null;
      return {
        id: w.id,
        name: w.name,
        role: w.role,
        status: r?.status ?? "",
        checkIn: r?.checkIn ?? "",
        checkOut: r?.checkOut ?? "",
        breakMinutes: r?.breakMinutes != null ? String(r.breakMinutes) : "",
        notes: r?.notes ?? "",
        isLate: r?.isLate ?? false,
        lateMinutes: r?.lateMinutes ?? 0,
        hours: r?.hours != null ? toNum(r.hours) : null,
        overtime: r?.overtimeHours != null && toNum(r.overtimeHours) > 0 ? toNum(r.overtimeHours) : null,
        saved: !!r,
        locked,
      };
    });
    const count = (st: string) => records.filter((r) => r.status === st).length;
    const notMarked = rows.filter((r) => !r.saved && !r.locked).length;
    return (
      <>
        {header}
        {tabs}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Link href={`/admin/attendance?date=${addDays(date, -1)}`} className={buttonClass("secondary", "sm")}>
            ← Previous day
          </Link>
          <form className="flex gap-1.5">
            <input type="date" name="date" defaultValue={date} max={today} className="h-8 rounded-lg border border-line bg-paper px-2 text-[13px]" />
            <button className={buttonClass("dark", "sm")}>Go</button>
          </form>
          {date < today ? (
            <Link href={`/admin/attendance?date=${addDays(date, 1)}`} className={buttonClass("secondary", "sm")}>
              Next day →
            </Link>
          ) : null}
          <span className="ml-1 text-[14px] font-semibold">{fmtDay(dateOnly(date), { weekday: "long", day: "numeric", month: "long" })}</span>
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="Present" value={count("PRESENT")} tone="good" />
          <Stat label="Absent" value={count("ABSENT")} tone={count("ABSENT") ? "bad" : undefined} />
          <Stat label="Late" value={records.filter((r) => r.isLate).length} tone={records.some((r) => r.isLate) ? "warn" : undefined} />
          <Stat label="Half day" value={count("HALF_DAY")} />
          <Stat label="Leave" value={count("LEAVE")} />
          <Stat label="Week off / holiday" value={count("WEEK_OFF") + count("HOLIDAY")} />
          <Stat label="Not marked" value={notMarked} tone={notMarked ? "warn" : "good"} />
        </div>
        <Register key={date} date={date} isToday={date === today} isAdmin={user.role === "ADMIN"} workers={rows} />
        {corrections.length ? (
          <Panel title="Corrections on this day" className="mt-6" padded={false}>
            <ul className="divide-y divide-line text-[13.5px]">
              {corrections.map((c) => {
                const p = (c.previous ?? {}) as Record<string, unknown>;
                const n = (c.next ?? null) as Record<string, unknown> | null;
                const show = (o: Record<string, unknown>) => [o.status, o.checkIn && `in ${o.checkIn}`, o.checkOut && `out ${o.checkOut}`, o.breakMinutes && `break ${o.breakMinutes}m`].filter(Boolean).join(" · ");
                return (
                  <li key={c.id} className="px-5 py-3">
                    <p>
                      <span className="font-semibold">{c.worker.name}</span>: <span className="text-muted line-through">{show(p) || "—"}</span> → {n ? show(n) : <em>cleared</em>}
                    </p>
                    <p className="text-[12.5px] text-muted">
                      “{c.reason}” · {c.correctedBy?.name ?? "someone"} · {fmtDateTime(c.createdAt)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ) : null}
      </>
    );
  }

  const start = `${month}-01`;
  const end = monthEnd(start);
  const days = daysInMonth(start);
  const records = await db.attendance.findMany({ where: { date: { gte: dateOnly(start), lte: dateOnly(end) }, workerId: { in: workers.map((w) => w.id) } } });
  const prevM = addDays(start, -1).slice(0, 7);
  const nextM = addDays(end, 1).slice(0, 7);
  return (
    <>
      {header}
      {tabs}
      <div className="mb-4 flex items-center gap-2">
        <Link href={`/admin/attendance?view=month&m=${prevM}`} className={buttonClass("secondary", "sm")}>
          ←
        </Link>
        <span className="text-[15px] font-bold">{new Date(`${start}T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={`/admin/attendance?view=month&m=${nextM}`} className={buttonClass("secondary", "sm")}>
          →
        </Link>
      </div>
      <Panel padded={false}>
        <div className="overflow-x-auto">
          <table className="border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-line">
                <th className="sticky left-0 z-10 bg-paper px-4 py-2 text-left font-semibold">Staff</th>
                {Array.from({ length: days }).map((_, i) => (
                  <th key={i} className="w-7 px-0.5 py-2 text-center font-semibold text-muted">
                    {i + 1}
                  </th>
                ))}
                <th className="px-3 py-2 font-semibold">P</th>
                <th className="px-3 py-2 font-semibold">½</th>
                <th className="px-3 py-2 font-semibold">A</th>
                <th className="px-3 py-2 font-semibold">L</th>
                <th className="px-3 py-2 font-semibold">Late</th>
                <th className="px-3 py-2 font-semibold">Hrs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {workers.map((w) => {
                const mine = records.filter((r) => r.workerId === w.id);
                const c = (s: string) => mine.filter((r) => r.status === s).length;
                const hrs = mine.reduce((t, r) => t + Number(r.hours ?? 0), 0);
                return (
                  <tr key={w.id}>
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-paper px-4 py-2 font-semibold">{w.name}</td>
                    {Array.from({ length: days }).map((_, i) => {
                      const iso = `${month}-${String(i + 1).padStart(2, "0")}`;
                      const r = mine.find((x) => isoDate(x.date) === iso);
                      const t = r ? ATTENDANCE[r.status].tone : null;
                      return (
                        <td key={i} className="px-0.5 py-1 text-center">
                          <Link
                            href={`/admin/attendance?date=${iso}`}
                            title={r ? ATTENDANCE[r.status].label : "Not marked"}
                            className={cx(
                              "mx-auto grid size-6 place-items-center rounded-md font-bold",
                              t === "green" && "bg-leaf-soft text-leaf",
                              t === "red" && "bg-danger-soft text-danger",
                              t === "amber" && "bg-saffron-soft text-[#8a5a12]",
                              t === "blue" && "bg-[#e3ecf6] text-[#2f5d8a]",
                              t === "neutral" && "bg-cream text-muted",
                              !r && "text-sand",
                            )}
                          >
                            {r ? ATTENDANCE[r.status].short : "·"}
                          </Link>
                        </td>
                      );
                    })}
                    <td className="px-3 text-center font-semibold tabular-nums">{c("PRESENT")}</td>
                    <td className="px-3 text-center tabular-nums">{c("HALF_DAY")}</td>
                    <td className="px-3 text-center tabular-nums">{c("ABSENT")}</td>
                    <td className="px-3 text-center tabular-nums">{c("LEAVE")}</td>
                    <td className="px-3 text-center tabular-nums">{mine.filter((r) => r.isLate).length || "—"}</td>
                    <td className="px-3 text-center tabular-nums">{hrs ? hrs.toFixed(1) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="mt-3 text-[12.5px] text-muted">P present · ½ half-day · A absent · L leave · H holiday · W week off. Click a day to edit it.</p>
    </>
  );
}
