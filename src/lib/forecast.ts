// Stock-depletion forecast (pure; unit-tested in tests/unit/forecast.test.ts).
//
//   daily usage   = stock used in the window ÷ days observed in the window
//   days remaining = stock on hand ÷ daily usage
//
// "Used" = kitchen consumption (manual + automatic from orders) + wastage − reversals.
// Rules that keep the numbers honest:
//  • fewer than MIN_DAYS days of history → no prediction ("not enough history")
//  • no usage at all in the window → no prediction ("no recent usage"), never "∞ days"
//  • if the last 7 days run hotter than the full window (e.g. a busy season), the
//    higher rate is used so the forecast errs on the side of re-ordering early
//  • every quantity is in the item's own unit (recipes are defined per item unit),
//    so no cross-unit conversion is needed

export const MIN_DAYS = 3;
export const RECENT_DAYS = 7;

export type StockStatus = "OUT" | "LOW" | "WATCH" | "HEALTHY" | "NO_DATA";

export type ForecastInput = {
  quantity: number; // current stock
  minStock: number; // owner's minimum level (0 = not set)
  usedInWindow: number; // total used over the window
  usedRecent: number; // total used in the last RECENT_DAYS days
  windowDays: number; // configured rolling window (e.g. 14)
  trackedDays: number; // days of history available (since item was added), capped by caller
  alertDays: number; // "low" when it will run out within this many days
  coverDays: number; // re-order enough for this many days
};

export type Forecast = {
  dailyUsage: number | null;
  daysRemaining: number | null;
  status: StockStatus;
  note: string | null;
  trend: "rising" | "falling" | "steady" | null;
  suggestedQty: number;
};

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function forecast(i: ForecastInput): Forecast {
  const qty = Math.max(0, i.quantity);
  const observed = Math.min(i.windowDays, Math.max(0, i.trackedDays));
  let dailyUsage: number | null = null;
  let note: string | null = null;
  let trend: Forecast["trend"] = null;

  if (observed < MIN_DAYS) {
    note = "Not enough history yet";
  } else if (i.usedInWindow <= 0) {
    note = "No usage recorded recently";
  } else {
    const windowRate = i.usedInWindow / observed;
    const recentDays = Math.min(RECENT_DAYS, observed);
    const recentRate = recentDays >= MIN_DAYS ? Math.max(0, i.usedRecent) / recentDays : windowRate;
    trend = recentRate > windowRate * 1.25 ? "rising" : recentRate < windowRate * 0.75 ? "falling" : "steady";
    dailyUsage = Math.max(windowRate, recentRate);
  }

  const daysRemaining = dailyUsage && dailyUsage > 0 ? round(qty / dailyUsage, 1) : null;
  const belowMin = i.minStock > 0 && qty <= i.minStock;

  let status: StockStatus;
  if (i.quantity <= 0) status = "OUT";
  else if (belowMin || (daysRemaining !== null && daysRemaining <= i.alertDays)) status = "LOW";
  else if (daysRemaining !== null && daysRemaining <= i.coverDays) status = "WATCH";
  else if (daysRemaining === null && i.minStock <= 0) status = "NO_DATA";
  else status = "HEALTHY";

  // Enough for `coverDays` of usage plus the safety minimum, minus what's on hand.
  const target = (dailyUsage ?? 0) * i.coverDays + i.minStock;
  const suggestedQty = Math.max(0, Math.ceil((target - qty) * 10) / 10);

  return { dailyUsage: dailyUsage === null ? null : round(dailyUsage, 3), daysRemaining, status, note, trend, suggestedQty };
}

/** Depletion date (YYYY-MM-DD) counted from `todayIso`, or null. */
export function depletionDate(todayIso: string, daysRemaining: number | null) {
  if (daysRemaining === null) return null;
  const d = new Date(`${todayIso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + Math.floor(daysRemaining));
  return d.toISOString().slice(0, 10);
}
