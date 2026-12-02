"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, Input, Select, Textarea } from "@/components/ui";
import { todayISO } from "@/lib/format";
import { addWorkerLogAction, recordSalaryAction } from "../actions";

export function LogForm({ workerId }: { workerId: string }) {
  return (
    <ActionForm action={addWorkerLogAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="workerId" value={workerId} />
      <FormField name="type" label="Type">
        <Select name="type" defaultValue="PERFORMANCE">
          <option value="ATTENDANCE_NOTE">Attendance note</option>
          <option value="PERFORMANCE">Performance</option>
          <option value="RECOGNITION">Recognition / praise</option>
          <option value="CUSTOMER_COMPLAINT">Customer complaint</option>
          <option value="INCIDENT">Incident</option>
          <option value="DISCIPLINARY">Disciplinary</option>
          <option value="OTHER">Other</option>
        </Select>
      </FormField>
      <FormField name="date" label="Date">
        <Input name="date" type="date" defaultValue={todayISO()} />
      </FormField>
      <FormField name="description" label="What happened?" className="sm:col-span-2">
        <Textarea name="description" rows={3} />
      </FormField>
      <FormField name="attachment" label="Attachment (optional, private)" className="sm:col-span-2">
        <input name="attachment" type="file" accept="image/*,application/pdf" className="block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-cream file:px-3 file:py-2 file:text-[13px] file:font-semibold" />
      </FormField>
      <div>
        <SubmitButton variant="secondary">Add note</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function SalaryForm({ workerId, periodStart, periodEnd, suggested }: { workerId: string; periodStart: string; periodEnd: string; suggested: number }) {
  return (
    <ActionForm action={recordSalaryAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="workerId" value={workerId} />
      <FormField name="periodStart" label="Period from">
        <Input name="periodStart" type="date" defaultValue={periodStart} />
      </FormField>
      <FormField name="periodEnd" label="to">
        <Input name="periodEnd" type="date" defaultValue={periodEnd} />
      </FormField>
      <FormField name="amount" label="Amount paid (₹)">
        <Input name="amount" type="number" min={0} step="1" defaultValue={suggested || ""} />
      </FormField>
      <FormField name="status" label="Status">
        <Select name="status" defaultValue="PAID">
          <option value="PAID">Paid in full</option>
          <option value="PARTIAL">Partly paid / advance</option>
          <option value="PENDING">Due (not paid yet)</option>
        </Select>
      </FormField>
      <FormField name="method" label="Method">
        <Select name="method" defaultValue="CASH">
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="OTHER">Other</option>
        </Select>
      </FormField>
      <FormField name="paidOn" label="Paid on">
        <Input name="paidOn" type="date" defaultValue={todayISO()} />
      </FormField>
      <FormField name="notes" label="Notes" className="sm:col-span-2">
        <Input name="notes" placeholder="Advance deducted, bonus…" />
      </FormField>
      <Checkbox name="alsoExpense" defaultChecked label="Also record as an expense (Staff salaries)" className="sm:col-span-2" />
      <div>
        <SubmitButton>Record payment</SubmitButton>
      </div>
    </ActionForm>
  );
}
