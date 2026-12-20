"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, todayISO } from "@/lib/format";

const refresh = (id: string) => {
  revalidatePath("/admin/pg", "layout");
  revalidatePath(`/admin/pg/applications/${id}`);
  revalidatePath("/stay");
};

const reviewSchema = z.object({
  id: f.id(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  quotedRent: f.optMoney(),
  quotedAdvance: f.optMoney(),
  note: f.optStr(500),
});

export async function reviewApplicationAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(reviewSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.decision === "REJECTED" && !d.note) return { ok: false, message: "Give a reason (kept private).", errors: { note: "Required when rejecting" } };
  const res = await db.$transaction(async (tx) => {
    const r = await tx.pgApplication.updateMany({
      where: { id: d.id, status: { in: ["PENDING", "APPROVED"] } },
      data: { status: d.decision, quotedRent: d.quotedRent, quotedAdvance: d.quotedAdvance, reviewNote: d.note, reviewedById: user.id, reviewedAt: new Date() },
    });
    if (r.count !== 1) return null;
    const a = await tx.pgApplication.findUniqueOrThrow({ where: { id: d.id } });
    await audit(tx, { userId: user.id, action: "status", entity: "PgApplication", entityId: a.id, summary: `${d.decision === "APPROVED" ? "approved" : "rejected"} PG application ${a.code} (${a.fullName})` });
    return a;
  });
  if (!res) return fail("This application has already been closed.");
  refresh(d.id);
  return ok(d.decision === "APPROVED" ? "Approved. Allot a bed when they're ready to move in." : "Application rejected.");
}

const admitSchema = z.object({
  id: f.id(),
  bedId: f.id(),
  joinedOn: f.date("Move-in date"),
  rent: f.money("Monthly fee"),
  deposit: f.money("Advance / deposit"),
  advancePaid: f.optMoney(),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  reference: f.optStr(80),
});

/**
 * Admission: allots a bed (capacity-checked under a row lock), creates the resident from the
 * application, and optionally records the advance as a DEPOSIT payment — kept apart from rent.
 */
export async function admitApplicationAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(admitSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.rent <= 0) return { ok: false, message: "Enter the monthly fee.", errors: { rent: "Required" } };
  if (d.advancePaid && d.advancePaid > d.deposit) return { ok: false, message: "Advance paid is more than the advance due.", errors: { advancePaid: "Too much" } };
  try {
    const resident = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PgBed" WHERE id = ${d.bedId} FOR UPDATE`;
      const app = await tx.pgApplication.findUnique({ where: { id: d.id } });
      if (!app) throw new Error("Application not found.");
      if (app.status !== "PENDING" && app.status !== "APPROVED") throw new Error("This application is already closed.");
      const bed = await tx.pgBed.findUnique({ where: { id: d.bedId }, include: { room: true, residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } }, select: { name: true } } } });
      if (!bed) throw new Error("Bed not found.");
      if (bed.room.status !== "ACTIVE") throw new Error(`Room ${bed.room.number} is not available (${bed.room.status.toLowerCase()}).`);
      if (bed.residents.length) throw new Error(`Bed ${bed.label} in room ${bed.room.number} is already taken by ${bed.residents[0].name}.`);
      if ((bed.room.roomFor === "BOYS" && app.gender === "FEMALE") || (bed.room.roomFor === "GIRLS" && app.gender === "MALE")) throw new Error(`Room ${bed.room.number} is for ${bed.room.roomFor.toLowerCase()} only.`);
      const r = await tx.pgResident.create({
        data: {
          name: app.fullName,
          phone: app.phone,
          email: app.email,
          guardianName: app.guardianName,
          guardianPhone: app.guardianPhone,
          gender: app.gender,
          bloodGroup: app.bloodGroup,
          permanentAddress: app.permanentAddress,
          course: [app.course, app.institution].filter(Boolean).join(", ") || null,
          emergencyContact: app.emergencyContact,
          idProofNote: app.idDocFileId ? "ID uploaded with application" : null,
          applicationId: app.id,
          bedId: bed.id,
          joinedOn: dateOnly(d.joinedOn),
          rent: d.rent,
          deposit: d.deposit,
          status: d.joinedOn > todayISO() ? "RESERVED" : "ACTIVE",
        },
      });
      await tx.pgApplication.update({ where: { id: app.id }, data: { status: "ADMITTED", quotedRent: d.rent, quotedAdvance: d.deposit, reviewedById: user.id, reviewedAt: new Date() } });
      if (d.advancePaid) await tx.pgPayment.create({ data: { residentId: r.id, type: "DEPOSIT", amount: d.advancePaid, paidOn: dateOnly(todayISO()), method: d.method, reference: d.reference, notes: "Advance at admission" } });
      await audit(tx, { userId: user.id, action: "create", entity: "PgResident", entityId: r.id, summary: `admitted ${app.fullName} (${app.code}) to room ${bed.room.number} bed ${bed.label}, ₹${d.rent}/month${d.advancePaid ? `, advance ₹${d.advancePaid} received` : ""}` });
      return r;
    });
    refresh(d.id);
    return ok(`${resident.name} admitted${resident.status === "RESERVED" ? " (bed reserved until move-in)" : ""}.`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't admit.");
  }
}
