import { describe, expect, it } from "vitest";
import { depletionDate, forecast, type ForecastInput } from "@/lib/forecast";

const base: ForecastInput = { quantity: 50, minStock: 0, usedInWindow: 70, usedRecent: 35, windowDays: 14, trackedDays: 30, alertDays: 3, coverDays: 7 };

describe("stock forecast", () => {
  it("divides stock by average daily usage (prompt example: 50 kg at 5 kg/day = 10 days)", () => {
    const f = forecast(base);
    expect(f.dailyUsage).toBe(5);
    expect(f.daysRemaining).toBe(10);
    expect(f.status).toBe("HEALTHY");
  });

  it("never predicts with zero usage (no divide-by-zero, no 'infinite days')", () => {
    const f = forecast({ ...base, usedInWindow: 0, usedRecent: 0 });
    expect(f.dailyUsage).toBeNull();
    expect(f.daysRemaining).toBeNull();
    expect(f.note).toMatch(/no usage/i);
    expect(f.status).toBe("NO_DATA");
  });

  it("does not predict for brand-new items with too little history", () => {
    const f = forecast({ ...base, trackedDays: 1 });
    expect(f.daysRemaining).toBeNull();
    expect(f.note).toMatch(/not enough history/i);
  });

  it("only counts days the item existed (a 5-day-old item is not averaged over 14 days)", () => {
    const f = forecast({ ...base, trackedDays: 5, usedInWindow: 25, usedRecent: 25 });
    expect(f.dailyUsage).toBe(5);
  });

  it("uses the busier recent rate when usage is rising (seasonality)", () => {
    const f = forecast({ ...base, usedInWindow: 70, usedRecent: 63 }); // window 5/day, recent 9/day
    expect(f.trend).toBe("rising");
    expect(f.dailyUsage).toBe(9);
    expect(f.daysRemaining).toBeCloseTo(5.6, 1);
    expect(f.status).toBe("WATCH");
  });

  it("flags LOW below the minimum level or within the alert window, OUT at zero", () => {
    expect(forecast({ ...base, quantity: 12 }).status).toBe("LOW"); // 2.4 days
    expect(forecast({ ...base, minStock: 60 }).status).toBe("LOW");
    expect(forecast({ ...base, quantity: 0 }).status).toBe("OUT");
    expect(forecast({ ...base, quantity: -3 }).status).toBe("OUT");
  });

  it("suggests enough to cover the cover period plus the minimum", () => {
    const f = forecast({ ...base, quantity: 10, minStock: 5 }); // 5/day × 7 + 5 − 10
    expect(f.suggestedQty).toBe(30);
    expect(forecast({ ...base, quantity: 500 }).suggestedQty).toBe(0);
  });

  it("works out the depletion date", () => {
    expect(depletionDate("2026-12-18", 10)).toBe("2026-12-28");
    expect(depletionDate("2026-12-30", 3.9)).toBe("2027-01-02");
    expect(depletionDate("2026-12-18", null)).toBeNull();
  });
});
