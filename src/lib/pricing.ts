// Order totals with discount and tax (pure; unit-tested).
//  • inclusive tax (menu prices already include GST): total = subtotal − discount,
//    and the tax shown is the portion contained in that total
//  • exclusive tax: tax is added on top of (subtotal − discount)

export type Totals = { subtotal: number; discount: number; taxPercent: number; taxAmount: number; total: number; inclusive: boolean };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function computeTotals(subtotal: number, discount: number, taxPercent: number, inclusive: boolean): Totals {
  const sub = r2(Math.max(0, subtotal));
  const disc = r2(Math.min(Math.max(0, discount), sub));
  const rate = Math.max(0, taxPercent) / 100;
  const base = r2(sub - disc);
  if (rate === 0) return { subtotal: sub, discount: disc, taxPercent: 0, taxAmount: 0, total: base, inclusive };
  if (inclusive) {
    const tax = r2(base - base / (1 + rate));
    return { subtotal: sub, discount: disc, taxPercent, taxAmount: tax, total: base, inclusive };
  }
  const tax = r2(base * rate);
  return { subtotal: sub, discount: disc, taxPercent, taxAmount: tax, total: r2(base + tax), inclusive };
}
