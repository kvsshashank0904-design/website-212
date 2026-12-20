"use client";

import { useState } from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, Input, Select } from "@/components/ui";
import { ORDER_STATUS } from "@/lib/labels";
import { defaultRestockOnCancel, nextStatuses, type AnyStatus } from "@/lib/order-rules";
import { refundOrderAction, setOrderStatusAction, setPaymentAction } from "../actions";

export function OrderControls({
  id,
  status,
  paymentStatus,
  paymentMethod,
  paymentRef,
  stockDeducted,
  stage,
  canRefund,
  refundable,
}: {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentRef: string | null;
  stockDeducted: boolean;
  stage: string;
  canRefund: boolean;
  refundable: number;
}) {
  const [cancelling, setCancelling] = useState(false);
  const final = status === "COMPLETED" || status === "CANCELLED";
  const next = nextStatuses(status as AnyStatus).filter((s) => s !== "CANCELLED");
  return (
    <div className="space-y-6">
      {!final ? (
        <div className="rounded-2xl border border-line bg-paper p-5">
          <p className="mb-3 text-[15px] font-bold">Move order to</p>
          <div className="flex flex-wrap gap-2">
            {next.map((s, i) => (
              <ActionForm key={s} action={setOrderStatusAction} reset={false} className="inline">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="status" value={s} />
                <SubmitButton variant={i === 0 ? "primary" : "secondary"} size="md" pendingText="…">
                  {ORDER_STATUS[s].label}
                </SubmitButton>
              </ActionForm>
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-muted">
            Ingredients are taken from stock when an order reaches <b>{ORDER_STATUS[stage]?.label ?? stage}</b> (Settings → Orders & tax){stockDeducted ? " — already done for this order." : "."}
          </p>
          <div className="mt-4 border-t border-line pt-4">
            {cancelling ? (
              <ActionForm action={setOrderStatusAction} reset={false} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="status" value="CANCELLED" />
                <FormField name="note" label="Reason for cancelling">
                  <Input name="note" placeholder="Customer cancelled, item unavailable…" autoFocus />
                </FormField>
                {stockDeducted ? (
                  <Checkbox name="restock" defaultChecked={defaultRestockOnCancel(status as AnyStatus)} label="Food was not cooked — put the ingredients back in stock" />
                ) : null}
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

      {paymentStatus !== "REFUNDED" ? (
        <ActionForm action={setPaymentAction} reset={false} className="space-y-3 rounded-2xl border border-line bg-paper p-5">
          <p className="text-[15px] font-bold">Payment</p>
          <input type="hidden" name="id" value={id} />
          <div className="grid grid-cols-2 gap-3">
            <FormField name="paymentStatus" label="Status">
              <Select name="paymentStatus" defaultValue={paymentStatus === "UNPAID" ? "PAID" : paymentStatus}>
                <option value="UNPAID">Unpaid</option>
                <option value="PAID">Paid</option>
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
          <FormField name="paymentRef" label="Transaction ID (optional)" hint="UPI reference / card slip number">
            <Input name="paymentRef" defaultValue={paymentRef ?? ""} />
          </FormField>
          <SubmitButton variant="secondary">Save payment</SubmitButton>
        </ActionForm>
      ) : null}

      {canRefund && paymentStatus !== "UNPAID" && refundable > 0 ? (
        <ActionForm action={refundOrderAction} className="space-y-3 rounded-2xl border border-line bg-paper p-5">
          <p className="text-[15px] font-bold">Record a refund</p>
          <input type="hidden" name="id" value={id} />
          <FormField name="amount" label={`Amount (up to ₹${refundable})`}>
            <Input name="amount" type="number" min={1} max={refundable} step="0.01" />
          </FormField>
          <FormField name="reason" label="Reason">
            <Input name="reason" placeholder="Order cancelled after payment, wrong item…" />
          </FormField>
          <SubmitButton variant="danger">Record refund</SubmitButton>
          <p className="text-[12px] text-muted">Records money returned to the customer. Refunds reduce sales in reports.</p>
        </ActionForm>
      ) : null}
    </div>
  );
}
