"use client";

import { useMemo, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Badge, Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { qty, rupees } from "@/lib/format";
import { STOCK_STATUS } from "@/lib/labels";
import { createPurchaseOrderAction } from "../actions";

type Item = { id: string; name: string; unit: string; category: string; quantity: number; costPerUnit: number; suggestedQty: number; status: string; supplierId: string | null };
type Line = { itemId: string; quantity: string; unitCost: string };

export function PoBuilder({ items, suppliers, defaultSupplier }: { items: Item[]; suppliers: { id: string; name: string }[]; defaultSupplier: string }) {
  const [supplier, setSupplier] = useState(defaultSupplier);
  const [lines, setLines] = useState<Line[]>(() =>
    items
      .filter((i) => ["OUT", "LOW", "WATCH"].includes(i.status) && i.suggestedQty > 0 && (!defaultSupplier || i.supplierId === defaultSupplier))
      .map((i) => ({ itemId: i.id, quantity: String(i.suggestedQty), unitCost: i.costPerUnit ? String(i.costPerUnit) : "" })),
  );
  const [adding, setAdding] = useState("");
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const set = (idx: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  const payload = JSON.stringify(lines.filter((l) => Number(l.quantity) > 0).map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) || 0 })));

  return (
    <ActionForm action={createPurchaseOrderAction} reset={false} className="space-y-5">
      <input type="hidden" name="lines" value={payload} />
      <div className="grid gap-4 rounded-2xl border border-line bg-paper p-5 sm:grid-cols-3">
        <FormField name="supplierId" label="Supplier">
          <Select name="supplierId" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            <option value="">— choose —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField name="expectedOn" label="Expected delivery">
          <Input name="expectedOn" type="date" />
        </FormField>
        <FormField name="notes" label="Notes" className="sm:col-span-3">
          <Textarea name="notes" rows={2} />
        </FormField>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[640px] text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-[12px] font-semibold uppercase tracking-wide text-muted">
              <th className="px-5 py-2.5">Item</th>
              <th className="px-3 py-2.5">In stock</th>
              <th className="px-3 py-2.5">Order qty</th>
              <th className="px-3 py-2.5">Cost / unit (₹)</th>
              <th className="px-3 py-2.5 text-right">Line total</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((l, idx) => {
              const it = byId.get(l.itemId)!;
              return (
                <tr key={l.itemId}>
                  <td className="px-5 py-2.5">
                    <p className="font-semibold">{it.name}</p>
                    <Badge tone={STOCK_STATUS[it.status].tone}>{STOCK_STATUS[it.status].label}</Badge>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink-soft">
                    {qty(it.quantity)} {it.unit}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <Input type="number" min="0" step="0.001" value={l.quantity} onChange={(e) => set(idx, { quantity: e.target.value })} className="h-9 w-24" aria-label={`Quantity of ${it.name}`} />
                      <span className="text-[12.5px] text-muted">{it.unit}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Input type="number" min="0" step="0.01" value={l.unitCost} onChange={(e) => set(idx, { unitCost: e.target.value })} className="h-9 w-28" aria-label={`Cost of ${it.name}`} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{rupees((Number(l.quantity) || 0) * (Number(l.unitCost) || 0), true)}</td>
                  <td className="px-3 py-2.5">
                    <button type="button" onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))} className="p-1 text-muted hover:text-danger" aria-label={`Remove ${it.name}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {lines.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-[13.5px] text-muted">
                  No items yet — add the items you want to order below.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          <Select value={adding} onChange={(e) => setAdding(e.target.value)} className="h-9 w-72" aria-label="Item to add">
            <option value="">Add an item…</option>
            {items
              .filter((i) => !lines.some((l) => l.itemId === i.id))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
          </Select>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!adding}
            onClick={() => {
              const it = byId.get(adding);
              if (!it) return;
              setLines((ls) => [...ls, { itemId: it.id, quantity: String(it.suggestedQty || 1), unitCost: it.costPerUnit ? String(it.costPerUnit) : "" }]);
              setAdding("");
            }}
          >
            <Plus className="size-4" /> Add
          </Button>
          <p className="ml-auto text-[15px]">
            Total <span className="text-xl font-extrabold tabular-nums">{rupees(total, true)}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Checkbox name="placeNow" defaultChecked label="Mark as ordered (sent to supplier)" />
        <SubmitButton size="lg" disabled={lines.length === 0}>
          Create purchase order
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
