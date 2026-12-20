"use client";

import { useState } from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { admitApplicationAction, reviewApplicationAction } from "../actions";

export function ReviewForm({ id, rent, advance }: { id: string; rent: number | null; advance: number | null }) {
  const [decision, setDecision] = useState<"APPROVED" | "REJECTED">("APPROVED");
  return (
    <ActionForm action={reviewApplicationAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="button" size="sm" variant={decision === "APPROVED" ? "dark" : "secondary"} onClick={() => setDecision("APPROVED")}>
          Approve
        </Button>
        <Button type="button" size="sm" variant={decision === "REJECTED" ? "danger" : "secondary"} onClick={() => setDecision("REJECTED")}>
          Reject
        </Button>
      </div>
      {decision === "APPROVED" ? (
        <>
          <FormField name="quotedRent" label="Monthly fee quoted (₹)">
            <Input name="quotedRent" type="number" min="0" defaultValue={rent ?? ""} />
          </FormField>
          <FormField name="quotedAdvance" label="Advance quoted (₹)">
            <Input name="quotedAdvance" type="number" min="0" defaultValue={advance ?? ""} />
          </FormField>
        </>
      ) : null}
      <FormField name="note" label={decision === "REJECTED" ? "Reason (private)" : "Note (private, optional)"} className="sm:col-span-2">
        <Textarea name="note" rows={2} />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton variant={decision === "REJECTED" ? "danger" : "primary"}>{decision === "APPROVED" ? "Save approval" : "Reject application"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function AdmitForm({ id, beds, today, rent, advance, preferredMoveIn }: { id: string; beds: { id: string; label: string; rate: number }[]; today: string; rent: number | null; advance: number | null; preferredMoveIn: string | null }) {
  const [bedId, setBedId] = useState(beds[0]?.id ?? "");
  const bed = beds.find((b) => b.id === bedId);
  if (!beds.length) return <p className="text-[13.5px] text-muted">No suitable vacant beds right now. Free a bed or add a room, then come back.</p>;
  return (
    <ActionForm action={admitApplicationAction} reset={false} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <FormField name="bedId" label="Allot bed" className="sm:col-span-2">
        <Select name="bedId" value={bedId} onChange={(e) => setBedId(e.target.value)}>
          {beds.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label} · ₹{b.rate}/month
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="joinedOn" label="Move-in date" hint="A future date reserves the bed">
        <Input name="joinedOn" type="date" defaultValue={preferredMoveIn && preferredMoveIn > today ? preferredMoveIn : today} />
      </FormField>
      <FormField name="rent" label="Monthly fee (₹)">
        <Input name="rent" type="number" min="1" defaultValue={rent ?? bed?.rate ?? ""} key={bedId} />
      </FormField>
      <FormField name="deposit" label="Advance / deposit due (₹)">
        <Input name="deposit" type="number" min="0" defaultValue={advance ?? 0} />
      </FormField>
      <FormField name="advancePaid" label="Advance received now (₹)" hint="Leave blank if not yet paid">
        <Input name="advancePaid" type="number" min="0" />
      </FormField>
      <FormField name="method" label="Paid by">
        <Select name="method" defaultValue="CASH">
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="CARD">Card</option>
          <option value="OTHER">Other</option>
        </Select>
      </FormField>
      <FormField name="reference" label="Transaction ID / receipt no.">
        <Input name="reference" />
      </FormField>
      <div className="sm:col-span-2">
        <SubmitButton>Admit &amp; allot bed</SubmitButton>
      </div>
    </ActionForm>
  );
}
