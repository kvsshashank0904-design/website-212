"use client";

import { Plus } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Input, Select } from "@/components/ui";
import { addAdjustmentAction } from "./actions";

export function AdjustmentDialog({ workers, month, today, workerId }: { workers: { id: string; name: string }[]; month: string; today: string; workerId?: string }) {
  return (
    <Dialog
      title="Advance, deduction, bonus or overtime"
      trigger={(open) => (
        <Button onClick={open}>
          <Plus className="size-4" /> Add adjustment
        </Button>
      )}
    >
      {(close) => (
        <ActionForm action={addAdjustmentAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          <FormField name="workerId" label="Staff member">
            <Select name="workerId" defaultValue={workerId ?? ""} required>
              <option value="" disabled>
                Choose…
              </option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="type" label="Type">
            <Select name="type" defaultValue="ADVANCE">
              <option value="ADVANCE">Advance (recovered from salary)</option>
              <option value="DEDUCTION">Deduction</option>
              <option value="BONUS">Bonus</option>
              <option value="OVERTIME">Overtime payment</option>
            </Select>
          </FormField>
          <FormField name="amount" label="Amount (₹)">
            <Input name="amount" type="number" min="1" step="1" required />
          </FormField>
          <FormField name="date" label="Date">
            <Input name="date" type="date" max={today} defaultValue={today} />
          </FormField>
          <FormField name="month" label="Salary month it applies to">
            <Input name="month" type="month" defaultValue={month} />
          </FormField>
          <FormField name="note" label="Note" hint="Required for deductions">
            <Input name="note" maxLength={200} />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Save</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}
