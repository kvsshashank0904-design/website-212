"use client";

import { useState } from "react";
import { Plus, ArrowDownUp, Truck, Pencil } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { todayISO, qty as fq } from "@/lib/format";
import { recordMovementAction, saveInventoryItemAction, saveSupplierAction } from "./actions";

type Supplier = { id: string; name: string; phone: string | null; notes: string | null };
export type InvItem = { id: string; name: string; category: string; unit: string; minStock: number; costPerUnit: number; supplierId: string | null; notes: string | null };

export function ItemForm({ item, suppliers, categories, onDone }: { item?: InvItem; suppliers: Supplier[]; categories: string[]; onDone: () => void }) {
  return (
    <ActionForm action={saveInventoryItemAction} onSuccess={onDone} className="grid gap-4 sm:grid-cols-2">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <FormField name="name" label="Item name" className="sm:col-span-2">
        <Input name="name" defaultValue={item?.name} required />
      </FormField>
      <FormField name="category" label="Category">
        <Input name="category" defaultValue={item?.category} list="inv-cats" required />
      </FormField>
      <datalist id="inv-cats">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <FormField name="unit" label="Unit">
        <Input name="unit" defaultValue={item?.unit ?? "kg"} list="inv-units" required />
      </FormField>
      <datalist id="inv-units">
        {["kg", "g", "L", "ml", "pcs", "packet", "box", "dozen", "bag", "tray"].map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <FormField name="minStock" label="Alert when at or below">
        <Input name="minStock" type="number" step="0.001" min="0" defaultValue={item?.minStock ?? 0} />
      </FormField>
      <FormField name="costPerUnit" label="Cost per unit (₹)" hint={item ? "Purchases update this automatically (average)" : undefined}>
        <Input name="costPerUnit" type="number" step="0.01" min="0" defaultValue={item?.costPerUnit || ""} />
      </FormField>
      {!item ? (
        <FormField name="openingQty" label="Opening stock" hint="Current quantity on hand (recorded as an opening movement)">
          <Input name="openingQty" type="number" step="0.001" min="0" />
        </FormField>
      ) : null}
      <FormField name="supplierId" label="Supplier">
        <Select name="supplierId" defaultValue={item?.supplierId ?? ""}>
          <option value="">—</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="notes" label="Notes" className="sm:col-span-2">
        <Textarea name="notes" rows={2} defaultValue={item?.notes ?? ""} />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton>{item ? "Save item" : "Add item"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function InventoryToolbar({ suppliers, categories }: { suppliers: Supplier[]; categories: string[] }) {
  return (
    <>
      <Dialog title="Suppliers" trigger={(open) => <Button variant="secondary" onClick={open}><Truck className="size-4" /> Suppliers</Button>}>
        {() => <Suppliers suppliers={suppliers} />}
      </Dialog>
      <Dialog title="Add stock item" wide trigger={(open) => <Button onClick={open}><Plus className="size-4" /> Add item</Button>}>
        {(close) => <ItemForm suppliers={suppliers} categories={categories} onDone={close} />}
      </Dialog>
    </>
  );
}

function Suppliers({ suppliers }: { suppliers: Supplier[] }) {
  const [edit, setEdit] = useState<Supplier | null>(null);
  return (
    <div className="space-y-4">
      {suppliers.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {suppliers.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-4 py-2 text-[14px]">
              <span>
                <span className="font-semibold">{s.name}</span> <span className="text-muted">{s.phone ?? ""}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => setEdit(s)}>
                <Pencil className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-muted">No suppliers yet.</p>
      )}
      <ActionForm key={edit?.id ?? "new"} action={saveSupplierAction} onSuccess={() => setEdit(null)} className="grid gap-3 rounded-xl bg-cream/50 p-4 sm:grid-cols-2">
        <p className="font-semibold sm:col-span-2">{edit ? `Edit ${edit.name}` : "Add supplier"}</p>
        {edit ? <input type="hidden" name="id" value={edit.id} /> : null}
        <FormField name="name" label="Name">
          <Input name="name" defaultValue={edit?.name} />
        </FormField>
        <FormField name="phone" label="Phone">
          <Input name="phone" defaultValue={edit?.phone ?? ""} />
        </FormField>
        <FormField name="notes" label="Notes" className="sm:col-span-2">
          <Input name="notes" defaultValue={edit?.notes ?? ""} />
        </FormField>
        <div>
          <SubmitButton size="sm">Save supplier</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function MovementForm({ item, onDone }: { item: { id: string; name: string; unit: string; quantity: number; costPerUnit: number }; onDone?: () => void }) {
  const [type, setType] = useState("PURCHASE");
  const [expense, setExpense] = useState(true);
  return (
    <ActionForm action={recordMovementAction} onSuccess={onDone} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="itemId" value={item.id} />
      <p className="rounded-xl bg-cream px-4 py-2.5 text-[13.5px] sm:col-span-2">
        In stock now: <span className="font-bold tabular-nums">{fq(item.quantity)} {item.unit}</span>
      </p>
      <FormField name="type" label="What happened?">
        <Select name="type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="PURCHASE">Purchase (stock in)</option>
          <option value="CONSUMPTION">Used in kitchen</option>
          <option value="WASTAGE">Wastage / spoiled</option>
          <option value="RETURN">Returned to supplier</option>
          <option value="ADJUSTMENT">Recount (set actual quantity)</option>
        </Select>
      </FormField>
      <FormField name="quantity" label={type === "ADJUSTMENT" ? `Counted quantity (${item.unit})` : `Quantity (${item.unit})`}>
        <Input name="quantity" type="number" step="0.001" min="0" required />
      </FormField>
      {type === "PURCHASE" ? (
        <>
          <FormField name="unitCost" label="Cost per unit (₹)">
            <Input name="unitCost" type="number" step="0.01" min="0" defaultValue={item.costPerUnit || ""} />
          </FormField>
          <FormField name="date" label="Purchase date">
            <Input name="date" type="date" defaultValue={todayISO()} />
          </FormField>
          <FormField name="expiryDate" label="Expiry date (perishables)" hint="Optional — enables expiry alerts for this lot">
            <Input name="expiryDate" type="date" min={todayISO()} />
          </FormField>
          <FormField name="batchCode" label="Batch / bill no. (optional)">
            <Input name="batchCode" />
          </FormField>
          <Checkbox name="recordExpense" checked={expense} onChange={(e) => setExpense(e.target.checked)} label="Also record this as an expense (Inventory purchases)" className="sm:col-span-2" />
          {expense ? (
            <FormField name="paymentMethod" label="Paid by">
              <Select name="paymentMethod" defaultValue="CASH">
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CARD">Card</option>
                <option value="OTHER">Other</option>
              </Select>
            </FormField>
          ) : null}
        </>
      ) : null}
      <FormField name="note" label="Note" className="sm:col-span-2">
        <Input name="note" placeholder={type === "WASTAGE" ? "Why was it wasted?" : "Optional"} />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton>Record</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function MovementButton({ item }: { item: { id: string; name: string; unit: string; quantity: number; costPerUnit: number } }) {
  return (
    <Dialog title={`Stock · ${item.name}`} trigger={(open) => <Button size="sm" variant="secondary" onClick={open}><ArrowDownUp className="size-3.5" /> Stock</Button>}>
      {(close) => <MovementForm item={item} onDone={close} />}
    </Dialog>
  );
}
