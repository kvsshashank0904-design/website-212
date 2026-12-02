"use client";

import { useState } from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Input, Select } from "@/components/ui";
import { ORDER_STATUS } from "@/lib/labels";
import { setOrderStatusAction, setPaymentAction } from "../actions";

const NEXT: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "PREPARING", "READY", "COMPLETED"],
  CONFIRMED: ["PREPARING", "READY", "COMPLETED"],
  PREPARING: ["READY", "COMPLETED"],
  READY: ["COMPLETED"],
};

export function OrderControls({ id, status, paymentStatus, paymentMethod }: { id: string; status: string; paymentStatus: string; paymentMethod: string | null }) {
  const [cancelling, setCancelling] = useState(false);
  const final = status === "COMPLETED" || status === "CANCELLED";
  return (
    <div className="space-y-6">
      {!final ? (
        <div className="rounded-2xl border border-line bg-paper p-5">
          <p className="mb-3 text-[15px] font-bold">Move order to</p>
          <div className="flex flex-wrap gap-2">
            {NEXT[status]?.map((s, i) => (
              <ActionForm key={s} action={setOrderStatusAction} reset={false} className="inline">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="status" value={s} />
                <SubmitButton variant={i === 0 ? "primary" : "secondary"} size="md" pendingText="…">
                  {ORDER_STATUS[s].label}
                </SubmitButton>
              </ActionForm>
            ))}
          </div>
          {status !== "COMPLETED" ? <p className="mt-3 text-[12.5px] text-muted">&ldquo;Completed&rdquo; is final and deducts recipe ingredients from stock.</p> : null}
          <div className="mt-4 border-t border-line pt-4">
            {cancelling ? (
              <ActionForm action={setOrderStatusAction} reset={false} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="status" value="CANCELLED" />
                <FormField name="note" label="Reason for cancelling">
                  <Input name="note" placeholder="Customer cancelled, item unavailable…" autoFocus />
                </FormField>
                <div className="flex gap-2">
                  <SubmitButton variant="danger">Cancel order</SubmitButton>
                  <button type="button" onClick={() => setCancelling(false)} className="px-3 text-[13px] font-semibold text-muted">
                    Keep it
                  </button>
                </div>
              </ActionForm>
            ) : (
              <button type="button" onClick={() => setCancelling(true)} className="text-[13px] font-semibold text-danger hover:underline">
                Cancel this order…
              </button>
            )}
          </div>
        </div>
      ) : null}

      <ActionForm action={setPaymentAction} reset={false} className="space-y-3 rounded-2xl border border-line bg-paper p-5">
        <p className="text-[15px] font-bold">Update payment</p>
        <input type="hidden" name="id" value={id} />
        <div className="grid grid-cols-2 gap-3">
          <FormField name="paymentStatus" label="Status">
            <Select name="paymentStatus" defaultValue={paymentStatus === "UNPAID" ? "PAID" : paymentStatus}>
              <option value="UNPAID">Unpaid</option>
              <option value="PAID">Paid</option>
              <option value="REFUNDED">Refunded</option>
            </Select>
          </FormField>
          <FormField name="paymentMethod" label="Method">
            <Select name="paymentMethod" defaultValue={paymentMethod ?? ""}>
              <option value="">—</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="OTHER">Other</option>
            </Select>
          </FormField>
        </div>
        <SubmitButton variant="secondary">Save payment</SubmitButton>
      </ActionForm>
    </div>
  );
}
