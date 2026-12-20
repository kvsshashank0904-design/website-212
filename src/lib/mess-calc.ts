// Mess subscription arithmetic (pure; unit-tested).
//   pending = total plan fee − (payments − refunds)

export type Txn = { type: "PAYMENT" | "REFUND"; amount: number };
export type PayState = "UNPAID" | "PARTIAL" | "PAID" | "OVERPAID" | "REFUNDED";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function subscriptionBalance(totalFee: number, txns: Txn[]) {
  const paid = r2(txns.filter((t) => t.type === "PAYMENT").reduce((s, t) => s + t.amount, 0));
  const refunded = r2(txns.filter((t) => t.type === "REFUND").reduce((s, t) => s + t.amount, 0));
  const net = r2(paid - refunded);
  const pending = r2(Math.max(0, totalFee - net));
  let state: PayState;
  if (refunded > 0 && net <= 0) state = "REFUNDED";
  else if (net <= 0) state = "UNPAID";
  else if (net < totalFee) state = "PARTIAL";
  else if (net > totalFee) state = "OVERPAID";
  else state = "PAID";
  return { paid, refunded, net, pending, state };
}

/** Inclusive end date: a 30-day plan starting 1 Jan ends 30 Jan. */
export function endDateFor(startIso: string, durationDays: number) {
  const d = new Date(`${startIso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(1, durationDays) - 1);
  return d.toISOString().slice(0, 10);
}

export type EffectiveStatus = "PENDING" | "UPCOMING" | "ACTIVE" | "EXPIRED" | "CANCELLED";

export function effectiveStatus(status: string, startIso: string, endIso: string, todayIso: string): EffectiveStatus {
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "PENDING") return endIso < todayIso ? "EXPIRED" : "PENDING";
  if (endIso < todayIso) return "EXPIRED";
  if (startIso > todayIso) return "UPCOMING";
  return "ACTIVE";
}

export function daysLeft(endIso: string, todayIso: string) {
  return Math.round((Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400_000);
}
