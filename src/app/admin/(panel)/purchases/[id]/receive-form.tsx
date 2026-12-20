"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, Input, Select } from "@/components/ui";
import { receivePurchaseAction } from "../actions";

export function ReceiveForm({ id, today, lines }: { id: string; today: string; lines: { id: string; name: string; unit: string; quantity: number; unitCost: number; expiry: string }[] }) {
  return (
    <ActionForm action={receivePurchaseAction} reset={false} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <p className="text-[13px] text-muted">Enter what actually arrived (0 if a line wasn&rsquo;t delivered). Stock goes up immediately; perishables get an expiry date for alerts.</p>
      <div className="space-y-3">
        {lines.map((l) => (
          <div key={l.id} className="rounded-xl bg-cream/40 p-3">
            <p className="mb-2 text-[14px] font-semibold">{l.name}</p>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[12px] text-muted">
                Received ({l.unit})
                <Input name={`qty_${l.id}`} type="number" min="0" step="0.001" defaultValue={l.quantity} className="mt-1 h-9" />
              </label>
              <label className="text-[12px] text-muted">
                Cost / unit
                <Input name={`cost_${l.id}`} type="number" min="0" step="0.01" defaultValue={l.unitCost} className="mt-1 h-9" />
              </label>
              <label className="text-[12px] text-muted">
                Expiry
                <Input name={`exp_${l.id}`} type="date" min={today} defaultValue={l.expiry} className="mt-1 h-9" />
              </label>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField name="receivedOn" label="Received on">
          <Input name="receivedOn" type="date" max={today} defaultValue={today} />
        </FormField>
        <FormField name="invoiceNumber" label="Invoice no.">
          <Input name="invoiceNumber" />
        </FormField>
      </div>
      <FormField name="invoice" label="Invoice photo / PDF (private)">
        <input name="invoice" type="file" accept="image/*,application/pdf" className="block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-cream file:px-3 file:py-2 file:text-[13px] file:font-semibold" />
      </FormField>
      <Checkbox name="recordExpense" defaultChecked label="Record the total as an expense (Inventory purchases)" />
      <FormField name="paymentMethod" label="Paid by">
        <Select name="paymentMethod" defaultValue="CASH">
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="CARD">Card</option>
          <option value="OTHER">Other</option>
        </Select>
      </FormField>
      <SubmitButton size="lg" className="w-full">
        Receive goods &amp; update stock
      </SubmitButton>
    </ActionForm>
  );
}
