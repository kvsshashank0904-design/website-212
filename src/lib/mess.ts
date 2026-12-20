import "server-only";
import { randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { dateOnly, isoDate, toNum, todayISO } from "./format";
import { effectiveStatus, endDateFor, subscriptionBalance, daysLeft } from "./mess-calc";

type Tx = Prisma.TransactionClient;

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L

/** Short, unguessable reference like MS-7K2Q9PXA (8 random chars ≈ 39 bits). */
export function genCode(prefix: string) {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${s}`;
}

export async function uniqueCode(tx: Tx, prefix: "MS" | "PG") {
  for (let i = 0; i < 5; i++) {
    const code = genCode(prefix);
    const clash = prefix === "MS" ? await tx.messSubscription.findUnique({ where: { code } }) : await tx.pgApplication.findUnique({ where: { code } });
    if (!clash) return code;
  }
  throw new Error("Couldn't generate a reference. Please try again.");
}

type SubLite = { status: string; startDate: Date; endDate: Date; totalFee: unknown; payments: { type: string; amount: unknown }[] };

/** Everything the UI needs about one subscription: money state + effective status. */
export function describe(sub: SubLite, today = todayISO()) {
  const bal = subscriptionBalance(
    toNum(sub.totalFee as never),
    sub.payments.map((p) => ({ type: p.type as "PAYMENT" | "REFUND", amount: toNum(p.amount as never) })),
  );
  const start = isoDate(sub.startDate);
  const end = isoDate(sub.endDate);
  const eff = effectiveStatus(sub.status as "PENDING" | "ACTIVE" | "CANCELLED", start, end, today);
  return { ...bal, start, end, effective: eff, daysLeft: daysLeft(end, today) };
}

/**
 * Creates a subscription and keeps the member's summary fields (plan, fee, renewal date) in
 * step so the older member list keeps working.
 */
export async function createSubscription(
  tx: Tx,
  input: { memberId: string; planId: string | null; planName: string; durationDays: number; startDate: string; totalFee: number; status: "PENDING" | "ACTIVE"; source: "ONLINE" | "ADMIN"; notes?: string | null; renewedFromId?: string | null },
) {
  const endIso = endDateFor(input.startDate, input.durationDays);
  const code = await uniqueCode(tx, "MS");
  const sub = await tx.messSubscription.create({
    data: {
      code,
      memberId: input.memberId,
      planId: input.planId,
      planName: input.planName,
      startDate: dateOnly(input.startDate),
      endDate: dateOnly(endIso),
      totalFee: input.totalFee,
      status: input.status,
      source: input.source,
      notes: input.notes ?? null,
      renewedFromId: input.renewedFromId ?? null,
    },
  });
  if (input.status === "ACTIVE") await syncMember(tx, input.memberId);
  return sub;
}

/** Member.renewalDate = day after the latest non-cancelled subscription ends. */
export async function syncMember(tx: Tx, memberId: string) {
  const latest = await tx.messSubscription.findFirst({ where: { memberId, status: "ACTIVE" }, orderBy: { endDate: "desc" } });
  if (!latest) return;
  const next = new Date(latest.endDate);
  next.setUTCDate(next.getUTCDate() + 1);
  await tx.messMember.update({ where: { id: memberId }, data: { renewalDate: next, planId: latest.planId, monthlyFee: latest.totalFee, status: "ACTIVE" } });
}
