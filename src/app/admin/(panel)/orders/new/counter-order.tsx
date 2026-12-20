"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, DietMark, Input, Select, cx } from "@/components/ui";
import { rupees } from "@/lib/format";
import { createCounterOrderAction } from "../actions";
import { computeTotals } from "@/lib/pricing";

type Item = { id: string; name: string; price: number; available: boolean; diet: "VEG" | "EGG" | "NON_VEG"; category: string };

export function CounterOrder({ items, taxPercent, taxInclusive }: { items: Item[]; taxPercent: number; taxInclusive: boolean }) {
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [type, setType] = useState("DINE_IN");
  const [discount, setDiscount] = useState("");
  const [complete, setComplete] = useState(true);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter((i) => !t || i.name.toLowerCase().includes(t) || i.category.toLowerCase().includes(t)).slice(0, 80);
  }, [items, q]);
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ item: items.find((i) => i.id === id)!, qty }))
    .filter((l) => l.item);
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
  const totals = computeTotals(subtotal, Number(discount) || 0, taxPercent, taxInclusive);
  const set = (id: string, qty: number) => setCart((c) => {
    const n = { ...c };
    if (qty <= 0) delete n[id];
    else n[id] = qty;
    return n;
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-start">
      <div className="rounded-2xl border border-line bg-paper">
        <div className="border-b border-line p-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dish or category…" className="pl-9" autoFocus />
          </label>
        </div>
        <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
          {list.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                disabled={!i.available}
                onClick={() => set(i.id, (cart[i.id] ?? 0) + 1)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-cream/60 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <DietMark diet={i.diet} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{i.name}</span>
                  <span className="text-[12px] text-muted">{i.available ? i.category : "Unavailable"}</span>
                </span>
                {cart[i.id] ? <span className="rounded-full bg-terracotta px-2 text-[12px] font-bold text-white">{cart[i.id]}</span> : null}
                <span className="w-14 text-right text-[14px] font-semibold tabular-nums">{rupees(i.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <ActionForm action={createCounterOrderAction} reset={false} className="space-y-4 rounded-2xl border border-line bg-paper p-5 lg:sticky lg:top-6">
        <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ id: l.item.id, qty: l.qty })))} />
        {lines.length === 0 ? (
          <p className="rounded-xl bg-cream/60 py-8 text-center text-[13.5px] text-muted">Tap dishes on the left to add them.</p>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => (
              <li key={l.item.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{l.item.name}</span>
                <div className="inline-flex h-8 items-center rounded-full border border-line">
                  <button type="button" onClick={() => set(l.item.id, l.qty - 1)} className="grid h-full w-7 place-items-center" aria-label="Less">
                    <Minus className="size-3" />
                  </button>
                  <span className="w-6 text-center text-[13px] font-bold tabular-nums">{l.qty}</span>
                  <button type="button" onClick={() => set(l.item.id, l.qty + 1)} className="grid h-full w-7 place-items-center" aria-label="More">
                    <Plus className="size-3" />
                  </button>
                </div>
                <span className="w-16 text-right text-[14px] font-semibold tabular-nums">{rupees(l.item.price * l.qty)}</span>
                <button type="button" onClick={() => set(l.item.id, 0)} className="p-1 text-muted hover:text-danger" aria-label="Remove">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-cream p-1">
          {[
            ["DINE_IN", "Dine-in"],
            ["TAKEAWAY", "Takeaway"],
            ["DELIVERY", "Delivery"],
          ].map(([v, l]) => (
            <label key={v} className={cx("cursor-pointer rounded-lg py-1.5 text-center text-[13px] font-semibold", type === v ? "bg-paper shadow-soft" : "text-muted")}>
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField name="customerName" label="Customer / table">
            <Input name="customerName" placeholder="Table 4" />
          </FormField>
          <FormField name="customerPhone" label="Phone (optional)">
            <Input name="customerPhone" type="tel" />
          </FormField>
        </div>
        {type === "DELIVERY" ? (
          <FormField name="deliveryAddress" label="Delivery address">
            <Input name="deliveryAddress" />
          </FormField>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <FormField name="discount" label="Discount ₹">
            <Input name="discount" type="number" min={0} step="1" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </FormField>
          <FormField name="paymentMethod" label="Paid by">
            <Select name="paymentMethod" defaultValue="CASH">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="OTHER">Other</option>
            </Select>
          </FormField>
        </div>
        <FormField name="paymentRef" label="Transaction ID (optional)">
          <Input name="paymentRef" placeholder="UPI reference" />
        </FormField>
        <FormField name="notes" label="Notes">
          <Input name="notes" />
        </FormField>
        <Checkbox name="completeNow" checked={complete} onChange={(e) => setComplete(e.target.checked)} label="Served & paid now (mark completed)" />
        {totals.taxAmount > 0 ? (
          <p className="flex justify-between text-[13px] text-muted">
            <span>Tax {taxPercent}%{taxInclusive ? " (included)" : ""}</span>
            <span className="tabular-nums">{rupees(totals.taxAmount, true)}</span>
          </p>
        ) : null}
        <div className="flex items-baseline justify-between border-t border-line pt-4">
          <span className="font-bold">Total</span>
          <span className="text-3xl font-extrabold tabular-nums">{rupees(totals.total, true)}</span>
        </div>
        <SubmitButton size="lg" className="w-full" disabled={lines.length === 0} pendingText="Creating…">
          {complete ? "Complete order" : "Send to kitchen"}
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
