"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { addDays, dateOnly, isoDate, toNum, todayISO } from "@/lib/format";
import { createSubscription, describe, syncMember } from "@/lib/mess";

const refresh = () => {
  revalidatePath("/admin/mess", "layout");
  revalidatePath("/admin/payments");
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
  mealTimings: f.optStr(200),
  terms: f.optStr(2000),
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

// ───────── Subscriptions ─────────

const subSchema = z.object({
  memberId: f.optId(),
  name: f.optStr(80),
  phone: f.optPhone(),
  email: f.optEmail(),
  planId: f.id(),
  startDate: f.date("Start date"),
  totalFee: f.optMoney(),
  notes: f.optStr(500),
  payNow: f.optMoney(),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  reference: f.optStr(80),
});

/** Owner registers a customer at the counter: subscription is ACTIVE straight away. */
export async function createSubscriptionAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(subSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const plan = await db.messPlan.findUnique({ where: { id: d.planId } });
  if (!plan) return fail("Choose a plan.");
  const fee = d.totalFee ?? (plan.price !== null ? toNum(plan.price) : null);
  if (fee === null) return { ok: false, message: "This plan has no fixed price — enter the fee.", errors: { totalFee: "Required" } };
  if (!d.memberId && (!d.name || !d.phone)) return { ok: false, message: "Enter the customer's name and phone.", errors: { name: d.name ? "" : "Required", phone: d.phone ? "" : "Required" } };
  if (d.payNow && d.payNow > fee) return { ok: false, message: "Payment is more than the plan fee.", errors: { payNow: "Too much" } };
  const sub = await db.$transaction(async (tx) => {
    const memberId =
      d.memberId ??
      (await tx.messMember.create({ data: { name: d.name!, phone: d.phone!, email: d.email, planId: plan.id, monthlyFee: fee, joinedOn: dateOnly(d.startDate), status: "ACTIVE" } })).id;
    const sub = await createSubscription(tx, { memberId, planId: plan.id, planName: plan.name, durationDays: plan.durationDays, startDate: d.startDate, totalFee: fee, status: "ACTIVE", source: "ADMIN", notes: d.notes });
    if (d.payNow) await tx.messPayment.create({ data: { memberId, subscriptionId: sub.id, type: "PAYMENT", amount: d.payNow, paidOn: dateOnly(todayISO()), periodStart: sub.startDate, periodEnd: sub.endDate, method: d.method, reference: d.reference } });
    await audit(tx, { userId: user.id, action: "create", entity: "MessSubscription", entityId: sub.id, summary: `registered mess subscription ${sub.code} (${plan.name}, ₹${fee})${d.payNow ? ` with ₹${d.payNow} paid` : ""}` });
    return sub;
  });
  refresh();
  return ok(`Subscription ${sub.code} created.`);
}

const txnSchema = z.object({
  subscriptionId: f.id(),
  type: z.enum(["PAYMENT", "REFUND"]),
  amount: f.positiveMoney("Amount"),
  paidOn: f.date("Date"),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  reference: f.optStr(80),
  notes: f.optStr(300),
});

/** Partial payments and refunds against one subscription. Refunds can't exceed what was paid. */
export async function subscriptionTxnAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(txnSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.paidOn > todayISO()) return { ok: false, message: "Date can't be in the future.", errors: { paidOn: "Future date" } };
  try {
    const msg = await db.$transaction(async (tx) => {
      // Lock the subscription row so two cashiers can't overpay/over-refund concurrently.
      await tx.$queryRaw`SELECT id FROM "MessSubscription" WHERE id = ${d.subscriptionId} FOR UPDATE`;
      const sub = await tx.messSubscription.findUnique({ where: { id: d.subscriptionId }, include: { payments: true, member: true } });
      if (!sub) throw new Error("Subscription not found.");
      const bal = describe(sub);
      if (d.type === "PAYMENT" && d.amount > bal.pending) throw new Error(bal.pending > 0 ? `Only ₹${bal.pending} is pending on this plan.` : "Nothing is pending on this plan.");
      if (d.type === "REFUND" && d.amount > bal.net) throw new Error(`Refund can't be more than the ₹${bal.net} paid.`);
      const p = await tx.messPayment.create({ data: { memberId: sub.memberId, subscriptionId: sub.id, type: d.type, amount: d.amount, paidOn: dateOnly(d.paidOn), periodStart: sub.startDate, periodEnd: sub.endDate, method: d.method, reference: d.reference, notes: d.notes } });
      await audit(tx, { userId: user.id, action: "payment", entity: "MessPayment", entityId: p.id, summary: `${d.type === "REFUND" ? "refunded" : "received"} ₹${d.amount} ${d.type === "REFUND" ? "to" : "from"} ${sub.member.name} (${sub.code})` });
      return d.type === "REFUND" ? "Refund recorded." : "Payment recorded.";
    });
    refresh();
    return ok(msg);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't save.");
  }
}

const statusSchema = z.object({ id: f.id(), to: z.enum(["ACTIVE", "CANCELLED"]), reason: f.optStr(300) });

/** Confirm an online registration, or cancel a subscription (reason required). */
export async function setSubscriptionStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(statusSchema, form);
  if (parsed.error) return parsed.error;
  const { id, to, reason } = parsed.data;
  if (to === "CANCELLED" && !reason) return { ok: false, message: "Give a reason for cancelling.", errors: { reason: "Required" } };
  const sub = await db.messSubscription.findUnique({ where: { id } });
  if (!sub) return fail("Not found.");
  const from = to === "ACTIVE" ? ["PENDING"] : ["PENDING", "ACTIVE"];
  const res = await db.$transaction(async (tx) => {
    const r = await tx.messSubscription.updateMany({ where: { id, status: { in: from as ("PENDING" | "ACTIVE")[] } }, data: { status: to, ...(to === "CANCELLED" ? { cancelledAt: new Date(), notes: [sub.notes, `Cancelled: ${reason}`].filter(Boolean).join("\n") } : {}) } });
    if (r.count !== 1) return 0;
    if (to === "ACTIVE") await syncMember(tx, sub.memberId);
    await audit(tx, { userId: user.id, action: "status", entity: "MessSubscription", entityId: id, summary: `${to === "ACTIVE" ? "confirmed" : "cancelled"} mess subscription ${sub.code}${reason ? ` — ${reason}` : ""}` });
    return 1;
  });
  if (!res) return fail("This subscription can't be changed any more.");
  refresh();
  return ok(to === "ACTIVE" ? "Subscription confirmed." : "Subscription cancelled. Record a refund if money is returned.");
}

const renewSchema = z.object({ id: f.id(), planId: f.optId(), startDate: f.optDate() });

/** Renewal = a new subscription that starts the day after the old one ends (or today, if lapsed). */
export async function renewSubscriptionAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(renewSchema, form);
  if (parsed.error) return parsed.error;
  const old = await db.messSubscription.findUnique({ where: { id: parsed.data.id } });
  if (!old) return fail("Not found.");
  const plan = await db.messPlan.findUnique({ where: { id: parsed.data.planId ?? old.planId ?? "" } });
  if (!plan || !plan.isActive) return fail("That plan is no longer offered — pick another plan.");
  const fee = plan.price !== null ? toNum(plan.price) : toNum(old.totalFee);
  const after = addDays(isoDate(old.endDate), 1);
  const start = parsed.data.startDate ?? (after < todayISO() ? todayISO() : after);
  const sub = await db.$transaction(async (tx) => {
    const s = await createSubscription(tx, { memberId: old.memberId, planId: plan.id, planName: plan.name, durationDays: plan.durationDays, startDate: start, totalFee: fee, status: "ACTIVE", source: "ADMIN", renewedFromId: old.id });
    await audit(tx, { userId: user.id, action: "create", entity: "MessSubscription", entityId: s.id, summary: `renewed ${old.code} → ${s.code} (${plan.name}, from ${start})` });
    return s;
  });
  refresh();
  return ok(`Renewed as ${sub.code}, starting ${start}.`);
}
