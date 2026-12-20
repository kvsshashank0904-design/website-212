"use client";

import { Plus, Pencil, IndianRupee } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { addDays, todayISO } from "@/lib/format";
import { recordMessPaymentAction, saveMealCountAction, saveMemberAction, saveMessMenuAction, savePlanAction } from "./actions";

type PlanOpt = { id: string; name: string; price: number | null; durationDays: number };
type Member = { id: string; name: string; phone: string; email: string | null; planId: string | null; monthlyFee: number; joinedOn: string; renewalDate: string; status: string; notes: string | null };

export function MemberButton({ plans, member }: { plans: PlanOpt[]; member?: Member }) {
  return (
    <Dialog
      title={member ? `Edit ${member.name}` : "Add mess member"}
      wide
      trigger={(open) =>
        member ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button onClick={open}>
            <Plus className="size-4" /> Add member
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveMemberAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          {member ? <input type="hidden" name="id" value={member.id} /> : null}
          <FormField name="name" label="Name">
            <Input name="name" defaultValue={member?.name} />
          </FormField>
          <FormField name="phone" label="Mobile">
            <Input name="phone" type="tel" defaultValue={member?.phone} />
          </FormField>
          <FormField name="email" label="Email (optional)">
            <Input name="email" type="email" defaultValue={member?.email ?? ""} />
          </FormField>
          <FormField name="planId" label="Plan">
            <Select name="planId" defaultValue={member?.planId ?? plans[0]?.id ?? ""}>
              <option value="">No plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="monthlyFee" label="Fee (₹)" hint="What this member pays per period">
            <Input name="monthlyFee" type="number" min={0} defaultValue={member?.monthlyFee ?? plans[0]?.price ?? ""} />
          </FormField>
          <FormField name="joinedOn" label="Joined on">
            <Input name="joinedOn" type="date" defaultValue={member?.joinedOn ?? todayISO()} />
          </FormField>
          <FormField name="renewalDate" label="Next fee due on" hint={member ? undefined : "Defaults to the joining date (first fee due)"}>
            <Input name="renewalDate" type="date" defaultValue={member?.renewalDate} />
          </FormField>
          <FormField name="status" label="Status">
            <Select name="status" defaultValue={member?.status ?? "ACTIVE"}>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="LEFT">Left / deactivated</option>
            </Select>
          </FormField>
          <FormField name="notes" label="Notes" className="sm:col-span-2">
            <Textarea name="notes" rows={2} defaultValue={member?.notes ?? ""} />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Save member</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function PaymentButton({ member }: { member: { id: string; name: string; fee: number; renewal: string; duration: number } }) {
  return (
    <Dialog title={`Record fee · ${member.name}`} trigger={(open) => <Button size="sm" variant="secondary" onClick={open}><IndianRupee className="size-3.5" /> Pay</Button>}>
      {(close) => (
        <ActionForm action={recordMessPaymentAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="memberId" value={member.id} />
          <FormField name="amount" label="Amount (₹)">
            <Input name="amount" type="number" min={0} defaultValue={member.fee || ""} />
          </FormField>
          <FormField name="paidOn" label="Paid on">
            <Input name="paidOn" type="date" defaultValue={todayISO()} />
          </FormField>
          <FormField name="periodStart" label="Covers from">
            <Input name="periodStart" type="date" defaultValue={member.renewal} />
          </FormField>
          <FormField name="periodEnd" label="to">
            <Input name="periodEnd" type="date" defaultValue={addDays(member.renewal, member.duration - 1)} />
          </FormField>
          <FormField name="method" label="Method">
            <Select name="method" defaultValue="CASH">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="OTHER">Other</option>
            </Select>
          </FormField>
          <FormField name="notes" label="Notes">
            <Input name="notes" />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Record payment</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function PlanButton({ plan }: { plan?: { id: string; name: string; mealTimings: string | null; terms: string | null; description: string | null; meals: string[]; price: number | null; durationDays: number; isPublic: boolean; isActive: boolean; sortOrder: number } }) {
  return (
    <Dialog
      title={plan ? `Edit ${plan.name}` : "New mess plan"}
      trigger={(open) =>
        plan ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button variant="secondary" onClick={open}>
            <Plus className="size-4" /> New plan
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={savePlanAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          {plan ? <input type="hidden" name="id" value={plan.id} /> : null}
          <FormField name="name" label="Plan name" className="sm:col-span-2">
            <Input name="name" defaultValue={plan?.name} />
          </FormField>
          <FormField name="meals" label="Meals included" className="sm:col-span-2">
            <div className="flex flex-wrap gap-4 pt-1">
              {(["BREAKFAST", "LUNCH", "DINNER"] as const).map((m) => (
                <Checkbox key={m} name="meals" value={m} defaultChecked={plan?.meals.includes(m)} label={m.charAt(0) + m.slice(1).toLowerCase()} />
              ))}
            </div>
          </FormField>
          <FormField name="price" label="Price (₹)" hint="Leave empty to show “Ask for price”">
            <Input name="price" type="number" min={0} defaultValue={plan?.price ?? ""} />
          </FormField>
          <FormField name="durationDays" label="Valid for (days)">
            <Input name="durationDays" type="number" min={1} defaultValue={plan?.durationDays ?? 30} />
          </FormField>
          <FormField name="description" label="Description" className="sm:col-span-2">
            <Textarea name="description" rows={2} defaultValue={plan?.description ?? ""} />
          </FormField>
          <FormField name="mealTimings" label="Meal timings" className="sm:col-span-2">
            <Input name="mealTimings" defaultValue={plan?.mealTimings ?? ""} placeholder="Breakfast 7:30–9:30 · Lunch 12:30–2:30 · Dinner 7:30–9:30" />
          </FormField>
          <FormField name="terms" label="Plan-specific terms (optional)" className="sm:col-span-2">
            <Textarea name="terms" rows={2} defaultValue={plan?.terms ?? ""} />
          </FormField>
          <FormField name="sortOrder" label="Order">
            <Input name="sortOrder" type="number" min={0} defaultValue={plan?.sortOrder ?? 0} />
          </FormField>
          <div className="flex flex-col gap-2 pt-6">
            <Checkbox name="isPublic" defaultChecked={plan?.isPublic ?? true} label="Show on website" />
            <Checkbox name="isActive" defaultChecked={plan?.isActive ?? true} label="Active" />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>Save plan</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function MenuGrid({ days, values }: { days: string[]; values: Record<string, string> }) {
  return (
    <ActionForm action={saveMessMenuAction} reset={false}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13.5px]">
          <thead>
            <tr className="text-left text-[12px] font-semibold uppercase tracking-wide text-muted">
              <th className="w-28 py-2">Day</th>
              <th className="py-2">Breakfast / Tiffin</th>
              <th className="py-2">Lunch</th>
              <th className="py-2">Dinner</th>
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <tr key={d}>
                <td className="py-1.5 pr-2 font-semibold">{days[d]}</td>
                {(["BREAKFAST", "LUNCH", "DINNER"] as const).map((m) => (
                  <td key={m} className="py-1.5 pr-2">
                    <Input name={`m_${d}_${m}`} defaultValue={values[`${d}_${m}`] ?? ""} className="h-10 text-[13px]" placeholder="—" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4">
        <SubmitButton>Save weekly menu</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function MealCountForm() {
  return (
    <ActionForm action={saveMealCountAction} reset={false} className="grid gap-4">
      <FormField name="date" label="Date">
        <Input name="date" type="date" defaultValue={todayISO()} />
      </FormField>
      <FormField name="meal" label="Meal">
        <Select name="meal" defaultValue="LUNCH">
          <option value="BREAKFAST">Breakfast / Tiffin</option>
          <option value="LUNCH">Lunch</option>
          <option value="DINNER">Dinner</option>
        </Select>
      </FormField>
      <FormField name="count" label="Meals served (coupons collected)">
        <Input name="count" type="number" min={0} />
      </FormField>
      <FormField name="notes" label="Notes">
        <Input name="notes" />
      </FormField>
      <div>
        <SubmitButton>Save count</SubmitButton>
      </div>
    </ActionForm>
  );
}
