"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AttendanceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/forms";
import { addDays, dateOnly, hoursBetween, todayISO } from "@/lib/format";

const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "HOLIDAY", "WEEK_OFF"] as const;
const time = z.string().regex(/^\d{2}:\d{2}$/);

/** Saves the whole day's register in one transaction. Blank status = leave unmarked (or clear). */
export async function saveAttendanceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("attendance");
  const date = String(form.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Pick a date.");
  if (date > addDays(todayISO(), 1)) return fail("You can't mark attendance for future dates.");
  const ids = form.getAll("workerId").map(String).filter((x) => /^[a-z0-9]+$/i.test(x));
  const workers = await db.worker.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const existing = await db.attendance.findMany({ where: { date: dateOnly(date), workerId: { in: ids } } });

  let saved = 0;
  let cleared = 0;
  const errors: string[] = [];
  await db.$transaction(async (tx) => {
    for (const w of workers) {
      const status = String(form.get(`status_${w.id}`) ?? "");
      const ci = String(form.get(`in_${w.id}`) ?? "");
      const co = String(form.get(`out_${w.id}`) ?? "");
      const notes = String(form.get(`notes_${w.id}`) ?? "").trim().slice(0, 300) || null;
      const before = existing.find((e) => e.workerId === w.id);
      if (!status) {
        if (before) {
          await tx.attendance.delete({ where: { id: before.id } });
          cleared++;
          await audit(tx, { userId: user.id, action: "delete", entity: "Attendance", entityId: before.id, summary: `cleared ${w.name}'s attendance for ${date}`, before: { status: before.status } });
        }
        continue;
      }
      if (!STATUSES.includes(status as AttendanceStatus)) continue;
      const checkIn = ci && time.safeParse(ci).success ? ci : null;
      const checkOut = co && time.safeParse(co).success ? co : null;
      if (checkOut && !checkIn) {
        errors.push(`${w.name}: add a check-in time`);
        continue;
      }
      const hours = hoursBetween(checkIn, checkOut);
      const data = { status: status as AttendanceStatus, checkIn, checkOut, hours, notes };
      if (before && before.status === data.status && before.checkIn === checkIn && before.checkOut === checkOut && (before.notes ?? null) === notes) continue;
      await tx.attendance.upsert({
        where: { workerId_date: { workerId: w.id, date: dateOnly(date) } },
        update: data,
        create: { ...data, workerId: w.id, date: dateOnly(date) },
      });
      saved++;
      if (before) {
        await audit(tx, { userId: user.id, action: "update", entity: "Attendance", entityId: before.id, summary: `changed ${w.name}'s attendance on ${date}`, before: { status: before.status, checkIn: before.checkIn, checkOut: before.checkOut }, after: { status, checkIn, checkOut } });
      }
    }
    if (saved && !existing.length) await audit(tx, { userId: user.id, action: "create", entity: "Attendance", summary: `marked attendance for ${saved} staff on ${date}` });
  });
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/staff");
  revalidatePath("/admin");
  if (errors.length) return { ok: false, message: `Saved ${saved}. ${errors.join("; ")}` };
  return ok(saved || cleared ? `Attendance saved for ${date}${cleared ? ` (${cleared} cleared)` : ""}.` : "No changes.");
}
