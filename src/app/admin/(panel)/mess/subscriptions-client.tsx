"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { createSubscriptionAction, renewSubscriptionAction, setSubscriptionStatusAction, subscriptionTxnAction } from "./actions";

type PlanOpt = { id: string; name: string; price: number | null; durationDays: number };
const METHODS = [
  ["CASH", "Cash"],
  ["UPI", "UPI"],
  ["CARD", "Card"],
  ["BANK_TRANSFER", "Bank transfer"],
  ["OTHER", "Other"],
] as const;

export function NewSubscriptionButton({ plans, members, today }: { plans: PlanOpt[]; members: { id: string; label: string }[]; today: string }) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [existing, setExisting] = useState(false);
  const plan = plans.find((p) => p.id === planId);
  return (
    <Dialog
      title="Register a mess customer"
      wide
      trigger={(open) => (
        <Button onClick={open}>
          <Plus className="size-4" /> New subscription
        </Button>
      )}
    >
      {(close) => (
        <ActionForm action={createSubscriptionAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          <div className="flex gap-2 sm:col-span-2">
            <Button type="button" size="sm" variant={existing ? "secondary" : "dark"} onClick={() => setExisting(false)}>
              New customer
            </Button>
            <Button type="button" size="sm" variant={existing ? "dark" : "secondary"} onClick={() => setExisting(true)} disabled={!members.length}>
              Existing customer
            </Button>
          </div>
          {existing ? (
            <FormField name="memberId" label="Customer" className="sm:col-span-2">
              <Select name="memberId" defaultValue="">
                <option value="" disabled>
                  Choose…
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : (
            <>
              <FormField name="name" label="Name">
                <Input name="name" />
              </FormField>
              <FormField name="phone" label="Mobile">
                <Input name="phone" type="tel" />
              </FormField>
              <FormField name="email" label="Email (optional)" className="sm:col-span-2">
                <Input name="email" type="email" />
              </FormField>
            </>
          )}
          <FormField name="planId" label="Plan">
            <Select name="planId" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.durationDays} days{p.price !== null ? ` · ₹${p.price}` : ""}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="startDate" label="Start date">
            <Input name="startDate" type="date" defaultValue={today} />
          </FormField>
          <FormField name="totalFee" label="Plan fee (₹)" hint={plan?.price !== null ? "Leave blank to use the plan price" : "This plan has no fixed price"}>
            <Input name="totalFee" type="number" min="0" placeholder={plan?.price != null ? String(plan.price) : ""} key={planId} />
          </FormField>
          <FormField name="payNow" label="Paid now (₹)" hint="Optional — partial payments are fine">
            <Input name="payNow" type="number" min="0" />
          </FormField>
          <FormField name="method" label="Paid by">
            <Select name="method" defaultValue="CASH">
              {METHODS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="reference" label="Transaction ID / receipt no.">
            <Input name="reference" />
          </FormField>
          <FormField name="notes" label="Notes" className="sm:col-span-2">
            <Textarea name="notes" rows={2} />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Create subscription</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function TxnForm({ subscriptionId, pending, net, today }: { subscriptionId: string; pending: number; net: number; today: string }) {
  const [type, setType] = useState<"PAYMENT" | "REFUND">(pending > 0 ? "PAYMENT" : "REFUND");
  return (
    <ActionForm action={subscriptionTxnAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="subscriptionId" value={subscriptionId} />
      <input type="hidden" name="type" value={type} />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="button" size="sm" variant={type === "PAYMENT" ? "dark" : "secondary"} onClick={() => setType("PAYMENT")} disabled={pending <= 0}>
          Payment
        </Button>
        <Button type="button" size="sm" variant={type === "REFUND" ? "dark" : "secondary"} onClick={() => setType("REFUND")} disabled={net <= 0}>
          Refund
        </Button>
      </div>
      <FormField name="amount" label={type === "PAYMENT" ? `Amount (pending ₹${pending})` : `Refund (paid ₹${net})`}>
        <Input name="amount" type="number" min="1" step="0.01" defaultValue={type === "PAYMENT" && pending > 0 ? pending : ""} key={type} />
      </FormField>
      <FormField name="paidOn" label="Date">
        <Input name="paidOn" type="date" max={today} defaultValue={today} />
      </FormField>
      <FormField name="method" label="Method">
        <Select name="method" defaultValue="CASH">
          {METHODS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="reference" label="Transaction ID / receipt no.">
        <Input name="reference" />
      </FormField>
      <FormField name="notes" label="Note" className="sm:col-span-2">
        <Input name="notes" />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton disabled={type === "PAYMENT" ? pending <= 0 : net <= 0}>{type === "PAYMENT" ? "Record payment" : "Record refund"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CancelSubscription({ id }: { id: string }) {
  return (
    <ActionForm action={setSubscriptionStatusAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value="CANCELLED" />
      <FormField name="reason" label="Reason for cancelling">
        <Input name="reason" />
      </FormField>
      <SubmitButton variant="danger">Cancel subscription</SubmitButton>
    </ActionForm>
  );
}

export function RenewSubscription({ id, plans, currentPlanId, suggestedStart }: { id: string; plans: PlanOpt[]; currentPlanId: string | null; suggestedStart: string }) {
  return (
    <ActionForm action={renewSubscriptionAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <FormField name="planId" label="Plan">
        <Select name="planId" defaultValue={currentPlanId ?? plans[0]?.id}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.price !== null ? ` · ₹${p.price}` : ""}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="startDate" label="Starts">
        <Input name="startDate" type="date" defaultValue={suggestedStart} />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton variant="secondary">Renew</SubmitButton>
      </div>
    </ActionForm>
  );
}
