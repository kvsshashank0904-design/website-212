"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Validated pair (dataviz validator, light surface): income #2f6fa3, expenses #c0542a — CVD ΔE 17.7.
export const C_INCOME = "#2f6fa3";
export const C_EXPENSE = "#c0542a";
const INK = "#2b2118";
const MUTED = "#75685b";
const GRID = "#ece4d7";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const short = (n: number) => (Math.abs(n) >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : Math.abs(n) >= 1000 ? `₹${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `₹${Math.round(n)}`);

function Tip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string; payload: Record<string, unknown> }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-paper px-3 py-2 text-[12.5px] shadow-soft">
      <p className="mb-1 font-semibold text-ink">{(payload[0].payload.full as string) ?? label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink-soft">
          <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
          {p.name}
          <span className="ml-auto pl-4 font-semibold tabular-nums text-ink">{inr(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-[12.5px] text-ink-soft">
      {items.map(([name, color]) => (
        <span key={name} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: color }} /> {name}
        </span>
      ))}
    </div>
  );
}

/** Income vs expenses per period (grouped bars, one axis). */
export function IncomeExpenseChart({ data, height = 260 }: { data: { label: string; full?: string; income: number; expenses: number }[]; height?: number }) {
  const empty = data.every((d) => d.income === 0 && d.expenses === 0);
  return (
    <div>
      <Legend items={[["Income", C_INCOME], ["Expenses", C_EXPENSE]]} />
      {empty ? (
        <div className="grid place-items-center rounded-xl bg-cream/50 text-[13px] text-muted" style={{ height }}>
          No sales or expenses recorded in this period yet.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: MUTED, fontSize: 11 }} interval="preserveStartEnd" minTickGap={8} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 11 }} tickFormatter={short} width={52} />
            <Tooltip content={<Tip />} cursor={{ fill: "rgb(43 33 24 / 0.05)" }} />
            <Bar dataKey="income" name="Income" fill={C_INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expenses" name="Expenses" fill={C_EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

/** Single-series estimated profit; negative periods drop below the zero line. */
export function ProfitChart({ data, height = 200 }: { data: { label: string; full?: string; profit: number }[]; height?: number }) {
  const empty = data.every((d) => d.profit === 0);
  if (empty)
    return (
      <div className="grid place-items-center rounded-xl bg-cream/50 text-[13px] text-muted" style={{ height }}>
        Nothing recorded yet.
      </div>
    );
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 11 }} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 11 }} tickFormatter={short} width={52} />
        <ReferenceLine y={0} stroke={INK} strokeOpacity={0.35} />
        <Tooltip content={<Tip />} cursor={{ fill: "rgb(43 33 24 / 0.05)" }} />
        <Bar dataKey="profit" name="Est. profit" fill="#4a3d31" radius={[4, 4, 4, 4]} maxBarSize={26} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal magnitude bars (expense categories, stock usage) — one hue, direct value labels. */
export function RankBars({ data, color = C_EXPENSE, unit = "₹" }: { data: { name: string; value: number }[]; color?: string; unit?: "₹" | "" }) {
  if (!data.length) return <p className="py-8 text-center text-[13px] text-muted">Nothing recorded in this period.</p>;
  const max = Math.max(...data.map((d) => d.value)) || 1;
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.name} title={`${d.name}: ${unit === "₹" ? inr(d.value) : d.value}`}>
          <div className="mb-1 flex justify-between gap-3 text-[13px]">
            <span className="truncate text-ink-soft">{d.name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">
              {unit === "₹" ? inr(d.value) : d.value.toLocaleString("en-IN")}
              {unit === "₹" && total ? <span className="ml-1.5 font-normal text-muted">{Math.round((d.value / total) * 100)}%</span> : null}
            </span>
          </div>
          <div className="h-2 rounded-full bg-cream">
            <div className="h-2 rounded-full" style={{ width: `${Math.max(2, (d.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export { Cell };

/** Single-series daily usage bars (one hue; tooltip shows the exact quantity). */
export function UsageBars({ data, unit, height = 180, color = C_INCOME, empty = "No usage recorded in this period." }: { data: { label: string; full?: string; value: number }[]; unit: string; height?: number; color?: string; empty?: string }) {
  if (data.every((d) => d.value === 0))
    return (
      <div className="grid place-items-center rounded-xl bg-cream/50 text-[13px] text-muted" style={{ height }}>
        {empty}
      </div>
    );
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 11 }} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 11 }} width={44} />
        <Tooltip
          cursor={{ fill: "rgb(43 33 24 / 0.05)" }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <div className="rounded-xl border border-line bg-paper px-3 py-2 text-[12.5px] shadow-soft">
                <p className="font-semibold">{(payload[0].payload as { full?: string; label: string }).full ?? (payload[0].payload as { label: string }).label}</p>
                <p className="tabular-nums">
                  {Number(payload[0].value).toLocaleString("en-IN")} {unit}
                </p>
              </div>
            ) : null
          }
        />
        <Bar dataKey="value" name={unit} fill={color} radius={[4, 4, 0, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}
