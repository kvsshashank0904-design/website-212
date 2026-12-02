"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { addDays, dateOnly, isoDate, toNum } from "@/lib/format";

const refresh = () => {
  revalidatePath("/admin/mess");
  revalidatePath("/admin");
  revalidatePath("/stay");
};

const memberSchema = z.object({
  id: f.optId(),
  name: f.str(80, "Name"),
  phone: f.phone(),
  email: f.optEmail(),
  planId: f.optId(),
  monthlyFee: f.money("Fee"),
  joinedOn: f.date("Joining date"),
  renewalDate: f.optDate(),
  status: z.enum(["ACTIVE", "PAUSED", "LEFT"]),
  notes: f.optStr(500),
});

export async function saveMemberAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(memberSchema, form);
  if (parsed.error) return parsed.error;
  const { id, joinedOn, renewalDate, ...d } = parsed.data;
  const plan = d.planId ? await db.messPlan.findUnique({ where: { id: d.planId } }) : null;
  const data = { ...d, joinedOn: dateOnly(joinedOn), renewalDate: renewalDate ? dateOnly(renewalDate) : id ? undefined : dateOnly(joinedOn) };
  if (id) {
    const before = await db.messMember.findUniqueOrThrow({ where: { id } });
    const ch = diff({ ...before, monthlyFee: toNum(before.monthlyFee), joinedOn: isoDate(before.joinedOn), renewalDate: isoDate(before.renewalDate) || null } as Record<string, unknown>, { ...d, joinedOn, renewalDate } as Record<string, unknown>);
    await db.$transaction(async (tx) => {
      await tx.messMember.update({ where: { id }, data });
      if (ch.changed) await audit(tx, { userId: user.id, action: "update", entity: "MessMember", entityId: id, summary: `edited mess member ${d.name}`, before: ch.before, after: ch.after });
    });
  } else {
    await db.$transaction(async (tx) => {
      const m = await tx.messMember.create({ data: { ...data, renewalDate: data.renewalDate ?? dateOnly(joinedOn) } });
      await audit(tx, { userId: user.id, action: "create", entity: "MessMember", entityId: m.id, summary: `added mess member ${d.name}${plan ? ` (${plan.name})` : ""}` });
    });
  }
  refresh();
  return ok("Member saved.");
}

const paySchema = z.object({
  memberId: f.id(),
  amount: f.positiveMoney("Amount"),
  paidOn: f.date("Payment date"),
  periodStart: f.date("Period start"),
  periodEnd: f.date("Period end"),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  notes: f.optStr(300),
});

export async function recordMessPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(paySchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.periodEnd < d.periodStart) return { ok: false, message: "Period end is before start.", errors: { periodEnd: "Check dates" } };
  const m = await db.messMember.findUnique({ where: { id: d.memberId } });
  if (!m) return fail("Member not found.");
  const nextRenewal = addDays(d.periodEnd, 1);
  await db.$transaction(async (tx) => {
    const p = await tx.messPayment.create({ data: { memberId: m.id, amount: d.amount, paidOn: dateOnly(d.paidOn), periodStart: dateOnly(d.periodStart), periodEnd: dateOnly(d.periodEnd), method: d.method, notes: d.notes } });
    // Paying moves the renewal date forward (never backwards).
    if (!m.renewalDate || isoDate(m.renewalDate) < nextRenewal) await tx.messMember.update({ where: { id: m.id }, data: { renewalDate: dateOnly(nextRenewal), status: m.status === "LEFT" ? "LEFT" : "ACTIVE" } });
    await audit(tx, { userId: user.id, action: "payment", entity: "MessPayment", entityId: p.id, summary: `recorded mess fee ₹${d.amount} from ${m.name} (${d.periodStart} → ${d.periodEnd})`, after: d });
  });
  refresh();
  return ok(`Payment recorded. Next renewal ${nextRenewal}.`);
}

export async function deleteMessPaymentAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const p = await db.messPayment.findUnique({ where: { id }, include: { member: true } });
  if (!p) return fail("Payment not found.");
  await db.$transaction(async (tx) => {
    await tx.messPayment.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "MessPayment", entityId: id, summary: `deleted mess payment ₹${toNum(p.amount)} of ${p.member.name}`, before: { amount: toNum(p.amount), paidOn: isoDate(p.paidOn) } });
  });
  refresh();
  return ok("Payment deleted. Check the member's renewal date.");
}

const planSchema = z.object({
  id: f.optId(),
  name: f.str(60, "Name"),
  description: f.optStr(300),
  meals: z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.enum(["BREAKFAST", "LUNCH", "DINNER"])).min(1, "Choose at least one meal")),
  price: f.optMoney(),
  durationDays: f.int(1, 400, "Duration"),
  isPublic: f.bool(),
  isActive: f.bool(),
  sortOrder: f.optInt(0, 100),
});

export async function savePlanAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(planSchema, form);
  if (parsed.error) return parsed.error;
  const { id, sortOrder, ...d } = parsed.data;
  const clash = await db.messPlan.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "A plan with that name exists.", errors: { name: "Already exists" } };
  await db.$transaction(async (tx) => {
    const p = id ? await tx.messPlan.update({ where: { id }, data: { ...d, ...(sortOrder !== null ? { sortOrder } : {}) } }) : await tx.messPlan.create({ data: { ...d, sortOrder: sortOrder ?? 0 } });
    await audit(tx, { userId: user.id, action: id ? "update" : "create", entity: "MessPlan", entityId: p.id, summary: `${id ? "edited" : "added"} mess plan ${d.name}${d.price !== null ? ` (₹${d.price})` : ""}` });
  });
  refresh();
  return ok("Plan saved.");
}

export async function saveMessMenuAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const ops: { dayOfWeek: number; meal: "BREAKFAST" | "LUNCH" | "DINNER"; items: string }[] = [];
  for (let day = 0; day < 7; day++) {
    for (const meal of ["BREAKFAST", "LUNCH", "DINNER"] as const) {
      const v = String(form.get(`m_${day}_${meal}`) ?? "").trim().slice(0, 300);
      ops.push({ dayOfWeek: day, meal, items: v });
    }
  }
  await db.$transaction(async (tx) => {
    for (const o of ops) {
      if (o.items) await tx.messMenuEntry.upsert({ where: { dayOfWeek_meal: { dayOfWeek: o.dayOfWeek, meal: o.meal } }, update: { items: o.items }, create: o });
      else await tx.messMenuEntry.deleteMany({ where: { dayOfWeek: o.dayOfWeek, meal: o.meal } });
    }
    await audit(tx, { userId: user.id, action: "update", entity: "MessMenu", summary: "updated the weekly mess menu" });
  });
  refresh();
  return ok("Weekly mess menu saved.");
}

const countSchema = z.object({ date: f.date(), meal: z.enum(["BREAKFAST", "LUNCH", "DINNER"]), count: f.int(0, 5000, "Count"), notes: f.optStr(200) });

export async function saveMealCountAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requirePermission("mess.counts");
  const parsed = parseForm(countSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  await db.messMealCount.upsert({ where: { date_meal: { date: dateOnly(d.date), meal: d.meal } }, update: { count: d.count, notes: d.notes }, create: { ...d, date: dateOnly(d.date) } });
  refresh();
  return ok("Meal count saved.");
}
