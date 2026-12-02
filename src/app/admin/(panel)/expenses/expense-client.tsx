"use client";

import { useState } from "react";
import { Plus, Pencil, Tags } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { todayISO } from "@/lib/format";
import { saveExpenseAction, saveExpenseCategoryAction } from "./actions";

type Cat = { id: string; name: string; color: string | null; isActive: boolean };
type Exp = { id: string; title: string; categoryId: string; amount: number; date: string; paymentMethod: string; unit: string; recurrence: string; notes: string | null; receiptKey: string | null };

function ExpenseForm({ categories, expense, onDone }: { categories: Cat[]; expense?: Exp; onDone: () => void }) {
  return (
    <ActionForm action={saveExpenseAction} onSuccess={onDone} className="grid gap-4 sm:grid-cols-2">
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}
      <FormField name="title" label="What was it for?" className="sm:col-span-2">
        <Input name="title" defaultValue={expense?.title} placeholder="Electricity bill — November" required />
      </FormField>
      <FormField name="amount" label="Amount (₹)">
        <Input name="amount" type="number" step="0.01" min="0" defaultValue={expense?.amount} required />
      </FormField>
      <FormField name="date" label="Date">
        <Input name="date" type="date" defaultValue={expense?.date ?? todayISO()} required />
      </FormField>
      <FormField name="categoryId" label="Category">
        <Select name="categoryId" defaultValue={expense?.categoryId}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="paymentMethod" label="Paid by">
        <Select name="paymentMethod" defaultValue={expense?.paymentMethod ?? "CASH"}>
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="CARD">Card</option>
          <option value="OTHER">Other</option>
        </Select>
      </FormField>
      <FormField name="unit" label="For">
        <Select name="unit" defaultValue={expense?.unit ?? "RESTAURANT"}>
          <option value="RESTAURANT">Restaurant</option>
          <option value="MESS">Mess</option>
          <option value="PG">PG</option>
          <option value="GENERAL">General / shared</option>
        </Select>
      </FormField>
      <FormField name="recurrence" label="Repeats">
        <Select name="recurrence" defaultValue={expense?.recurrence ?? "NONE"}>
          <option value="NONE">One-time</option>
          <option value="WEEKLY">Every week</option>
          <option value="MONTHLY">Every month</option>
          <option value="YEARLY">Every year</option>
        </Select>
      </FormField>
      <FormField name="notes" label="Notes" className="sm:col-span-2">
        <Textarea name="notes" rows={2} defaultValue={expense?.notes ?? ""} />
      </FormField>
      <FormField name="receipt" label="Receipt / bill photo (private)" hint="Image or PDF, up to 6 MB. Only the owner can open it." className="sm:col-span-2">
        <input name="receipt" type="file" accept="image/*,application/pdf" className="block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-cream file:px-3 file:py-2 file:text-[13px] file:font-semibold" />
      </FormField>
      {expense?.receiptKey ? <Checkbox name="removeReceipt" label="Remove the attached receipt" className="sm:col-span-2" /> : null}
      <div className="sm:col-span-2">
        <SubmitButton>{expense ? "Save changes" : "Record expense"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ExpenseButton({ categories, expense }: { categories: Cat[]; expense?: Exp }) {
  return (
    <Dialog
      title={expense ? "Edit expense" : "Add expense"}
      wide
      trigger={(open) =>
        expense ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button onClick={open}>
            <Plus className="size-4" /> Add expense
          </Button>
        )
      }
    >
      {(close) => <ExpenseForm categories={categories} expense={expense} onDone={close} />}
    </Dialog>
  );
}

export function CategoriesButton({ categories }: { categories: Cat[] }) {
  const [edit, setEdit] = useState<Cat | null>(null);
  return (
    <Dialog title="Expense categories" trigger={(open) => <Button variant="secondary" onClick={open}><Tags className="size-4" /> Categories</Button>}>
      {() => (
        <div className="space-y-4">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-4 py-2 text-[14px]">
                <span className="size-2.5 rounded-full" style={{ background: c.color ?? "#999" }} />
                <span className="flex-1">{c.name}</span>
                {!c.isActive ? <span className="text-[12px] text-muted">hidden</span> : null}
                <Button size="sm" variant="ghost" onClick={() => setEdit(c)}>
                  <Pencil className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
          <ActionForm key={edit?.id ?? "new"} action={saveExpenseCategoryAction} onSuccess={() => setEdit(null)} className="grid gap-3 rounded-xl bg-cream/50 p-4 sm:grid-cols-[1fr_90px]">
            <p className="font-semibold sm:col-span-2">{edit ? `Edit ${edit.name}` : "New category"}</p>
            {edit ? <input type="hidden" name="id" value={edit.id} /> : null}
            <FormField name="name" label="Name">
              <Input name="name" defaultValue={edit?.name} />
            </FormField>
            <FormField name="color" label="Colour">
              <Input name="color" type="color" defaultValue={edit?.color ?? "#c0542a"} className="p-1" />
            </FormField>
            {edit ? <Checkbox name="isActive" defaultChecked={edit.isActive} label="Active" /> : <input type="hidden" name="isActive" value="on" />}
            <div className="sm:col-span-2">
              <SubmitButton size="sm">Save</SubmitButton>
            </div>
          </ActionForm>
        </div>
      )}
    </Dialog>
  );
}
