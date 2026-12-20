"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, isoDate, toNum, todayISO } from "@/lib/format";

const refresh = () => {
  revalidatePath("/admin/payments");
  revalidatePath("/admin/pg");
  revalidatePath("/admin");
  revalidatePath("/stay");
};
const bedLabel = (i: number) => String.fromCharCode(65 + i); // A, B, C…

const roomSchema = z.object({
  id: f.optId(),
  number: f.str(20, "Room number"),
  type: f.str(40, "Room type"),
  roomFor: z.enum(["BOYS", "GIRLS", "ANY"]),
  floor: f.optStr(20),
  capacity: f.int(1, 12, "Beds"),
  monthlyRate: f.money("Rent per bed"),
  status: z.enum(["ACTIVE", "MAINTENANCE", "INACTIVE"]),
  amenities: f.list(12),
  notes: f.optStr(300),
});

export async function saveRoomAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(roomSchema, form);
  if (parsed.error) return parsed.error;
  const { id, capacity, ...d } = parsed.data;
  const clash = await db.pgRoom.findFirst({ where: { number: d.number, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "That room number exists.", errors: { number: "Already exists" } };
  try {
    await db.$transaction(async (tx) => {
      if (!id) {
        const r = await tx.pgRoom.create({ data: { ...d, beds: { create: Array.from({ length: capacity }, (_, i) => ({ label: bedLabel(i) })) } } });
        await audit(tx, { userId: user.id, action: "create", entity: "PgRoom", entityId: r.id, summary: `added room ${d.number} (${capacity} beds, ₹${d.monthlyRate}/bed)` });
        return;
      }
      const before = await tx.pgRoom.findUniqueOrThrow({ where: { id }, include: { beds: { include: { residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } } } }, orderBy: { label: "asc" } } } });
      await tx.pgRoom.update({ where: { id }, data: d });
      const cur = before.beds.length;
      if (capacity > cur) {
        const used = new Set(before.beds.map((b) => b.label));
        const add: string[] = [];
        for (let i = 0; add.length < capacity - cur; i++) if (!used.has(bedLabel(i))) add.push(bedLabel(i));
        await tx.pgBed.createMany({ data: add.map((label) => ({ roomId: id, label })) });
      } else if (capacity < cur) {
        const empty = before.beds.filter((b) => b.residents.length === 0).reverse();
        if (empty.length < cur - capacity) throw new Error(`Only ${empty.length} bed(s) are empty — move residents out before reducing beds.`);
        await tx.pgBed.deleteMany({ where: { id: { in: empty.slice(0, cur - capacity).map((b) => b.id) } } });
      }
      const ch = diff({ ...before, monthlyRate: toNum(before.monthlyRate), capacity: cur } as Record<string, unknown>, { ...d, capacity } as Record<string, unknown>);
      if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "PgRoom", entityId: id, summary: `edited room ${d.number}`, before: ch.before, after: ch.after });
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't save the room.");
  }
  refresh();
  return ok("Room saved.");
}

const residentSchema = z.object({
  id: f.optId(),
  name: f.str(80, "Name"),
  phone: f.phone(),
  email: f.optEmail(),
  guardianName: f.optStr(80),
  guardianPhone: f.optPhone(),
  idProofNote: f.optStr(120),
  bedId: f.optId(),
  joinedOn: f.date("Joining date"),
  expectedLeaveOn: f.optDate(),
  rent: f.money("Rent"),
  deposit: f.money("Deposit"),
  status: z.enum(["ACTIVE", "RESERVED"]),
  notes: f.optStr(500),
});

export async function saveResidentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(residentSchema, form);
  if (parsed.error) return parsed.error;
  const { id, joinedOn, expectedLeaveOn, ...d } = parsed.data;
  const data = { ...d, joinedOn: dateOnly(joinedOn), expectedLeaveOn: expectedLeaveOn ? dateOnly(expectedLeaveOn) : null };
  try {
    await db.$transaction(async (tx) => {
      if (d.bedId) {
        const taken = await tx.pgResident.findFirst({ where: { bedId: d.bedId, status: { in: ["ACTIVE", "RESERVED"] }, ...(id ? { NOT: { id } } : {}) } });
        if (taken) throw new Error(`That bed is already taken by ${taken.name}.`);
      }
      if (id) {
        const before = await tx.pgResident.findUniqueOrThrow({ where: { id } });
        await tx.pgResident.update({ where: { id }, data });
        const ch = diff({ ...before, rent: toNum(before.rent), deposit: toNum(before.deposit), joinedOn: isoDate(before.joinedOn) } as Record<string, unknown>, { ...d, joinedOn } as Record<string, unknown>);
        if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "PgResident", entityId: id, summary: `edited resident ${d.name}`, before: ch.before, after: ch.after });
      } else {
        const r = await tx.pgResident.create({ data });
        await audit(tx, { userId: user.id, action: "create", entity: "PgResident", entityId: r.id, summary: `added resident ${d.name} (rent ₹${d.rent})` });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("That bed was just assigned to someone else.");
    return fail(e instanceof Error ? e.message : "Couldn't save the resident.");
  }
  refresh();
  return ok("Resident saved.");
}

const moveOutSchema = z.object({ id: f.id(), leftOn: f.date("Move-out date"), depositRefund: f.optMoney(), method: z.enum(["CASH", "UPI", "BANK_TRANSFER", "OTHER"]).default("CASH") });

export async function moveOutAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(moveOutSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const r = await db.pgResident.findUnique({ where: { id: d.id } });
  if (!r) return fail("Resident not found.");
  await db.$transaction(async (tx) => {
    await tx.pgResident.update({ where: { id: r.id }, data: { status: "LEFT", leftOn: dateOnly(d.leftOn), bedId: null } });
    if (d.depositRefund && d.depositRefund > 0) {
      await tx.pgPayment.create({ data: { residentId: r.id, type: "DEPOSIT_REFUND", amount: d.depositRefund, paidOn: dateOnly(d.leftOn), method: d.method, notes: "Deposit refunded at move-out" } });
    }
    await audit(tx, { userId: user.id, action: "update", entity: "PgResident", entityId: r.id, summary: `moved out ${r.name} on ${d.leftOn}${d.depositRefund ? ` (deposit refund ₹${d.depositRefund})` : ""}` });
  });
  refresh();
  return ok(`${r.name} moved out; the bed is free.`);
}

const paySchema = z.object({
  residentId: f.id(),
  type: z.enum(["RENT", "DEPOSIT", "DEPOSIT_REFUND", "OTHER"]),
  amount: f.positiveMoney("Amount"),
  forMonth: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d{4}-\d{2}$/).optional()),
  paidOn: f.date("Payment date"),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  reference: f.optStr(80),
  notes: f.optStr(300),
});

export async function recordPgPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(paySchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.type === "RENT" && !d.forMonth) return { ok: false, message: "Which month is this rent for?", errors: { forMonth: "Required for rent" } };
  const r = await db.pgResident.findUnique({ where: { id: d.residentId } });
  if (!r) return fail("Resident not found.");
  await db.$transaction(async (tx) => {
    const p = await tx.pgPayment.create({ data: { residentId: r.id, type: d.type, amount: d.amount, forMonth: d.forMonth ? dateOnly(`${d.forMonth}-01`) : null, paidOn: dateOnly(d.paidOn), method: d.method, reference: d.reference, notes: d.notes } });
    await audit(tx, { userId: user.id, action: "payment", entity: "PgPayment", entityId: p.id, summary: `recorded ${d.type.toLowerCase().replace("_", " ")} ₹${d.amount} from ${r.name}${d.forMonth ? ` for ${d.forMonth}` : ""}`, after: d });
  });
  refresh();
  return ok("Payment recorded.");
}

export async function deletePgPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const p = await db.pgPayment.findUnique({ where: { id }, include: { resident: true } });
  if (!p) return fail("Payment not found.");
  await db.$transaction(async (tx) => {
    await tx.pgPayment.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "PgPayment", entityId: id, summary: `deleted ${p.type.toLowerCase()} payment ₹${toNum(p.amount)} of ${p.resident.name}`, before: { amount: toNum(p.amount), paidOn: isoDate(p.paidOn) } });
  });
  refresh();
  return ok("Payment deleted.");
}

const mSchema = z.object({
  id: f.optId(),
  roomId: f.optId(),
  title: f.str(120, "Title"),
  description: f.optStr(600),
  cost: f.optMoney(),
  status: z.enum(["OPEN", "IN_PROGRESS", "DONE"]),
  reportedOn: f.date(),
  recordExpense: f.bool(),
});

export async function saveMaintenanceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(mSchema, form);
  if (parsed.error) return parsed.error;
  const { id, recordExpense, reportedOn, ...d } = parsed.data;
  await db.$transaction(async (tx) => {
    const before = id ? await tx.pgMaintenance.findUniqueOrThrow({ where: { id } }) : null;
    let expenseId = before?.expenseId ?? null;
    if (recordExpense && d.cost && !expenseId) {
      const cat = await tx.expenseCategory.upsert({ where: { name: "Maintenance" }, update: {}, create: { name: "Maintenance", color: "#8a6d3b" } });
      const e = await tx.expense.create({ data: { title: `PG maintenance — ${d.title}`, categoryId: cat.id, amount: d.cost, date: dateOnly(todayISO()), unit: "PG", createdById: user.id } });
      expenseId = e.id;
    }
    const data = { ...d, reportedOn: dateOnly(reportedOn), expenseId, resolvedOn: d.status === "DONE" ? before?.resolvedOn ?? dateOnly(todayISO()) : null };
    const m = id ? await tx.pgMaintenance.update({ where: { id }, data }) : await tx.pgMaintenance.create({ data });
    await audit(tx, { userId: user.id, action: id ? "update" : "create", entity: "PgMaintenance", entityId: m.id, summary: `${id ? "updated" : "logged"} PG maintenance "${d.title}" (${d.status.toLowerCase()})` });
  });
  refresh();
  revalidatePath("/admin/expenses");
  return ok("Maintenance saved.");
}
