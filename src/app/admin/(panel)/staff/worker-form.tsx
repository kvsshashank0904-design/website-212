"use client";

import { Plus, Pencil } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { ImageInput } from "@/components/admin/image-input";
import { saveWorkerAction } from "./actions";

export type WorkerData = {
  id: string;
  name: string;
  role: string;
  phone: string | null;
  email: string | null;
  employeeCode: string | null;
  department: string | null;
  shiftStart: string | null;
  joiningDate: string;
  wageType: string;
  wageRate: number;
  emergencyContact: string | null;
  notes: string | null;
  isActive: boolean;
  isPublic: boolean;
  publicTitle: string | null;
  publicBio: string | null;
  sortOrder: number;
  photo: string | null;
};

function WorkerForm({ w, onDone }: { w?: WorkerData; onDone: () => void }) {
  return (
    <ActionForm action={saveWorkerAction} onSuccess={onDone} className="grid gap-5 sm:grid-cols-[1fr_200px]">
      {w ? <input type="hidden" name="id" value={w.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="name" label="Full name">
          <Input name="name" defaultValue={w?.name} required />
        </FormField>
        <FormField name="role" label="Job role">
          <Input name="role" defaultValue={w?.role} placeholder="Cook, helper, cashier…" required />
        </FormField>
        <FormField name="employeeCode" label="Employee ID" hint="Optional, must be unique">
          <Input name="employeeCode" defaultValue={w?.employeeCode ?? ""} placeholder="BK-001" />
        </FormField>
        <FormField name="department" label="Department">
          <Input name="department" defaultValue={w?.department ?? ""} placeholder="Kitchen, service, PG…" />
        </FormField>
        <FormField name="email" label="Email">
          <Input name="email" type="email" defaultValue={w?.email ?? ""} />
        </FormField>
        <FormField name="shiftStart" label="Shift starts at" hint="Blank = default from Settings">
          <Input name="shiftStart" type="time" defaultValue={w?.shiftStart ?? ""} />
        </FormField>
        <FormField name="phone" label="Phone">
          <Input name="phone" type="tel" defaultValue={w?.phone ?? ""} />
        </FormField>
        <FormField name="joiningDate" label="Joining date">
          <Input name="joiningDate" type="date" defaultValue={w?.joiningDate} />
        </FormField>
        <FormField name="wageType" label="Pay structure">
          <Select name="wageType" defaultValue={w?.wageType ?? "MONTHLY"}>
            <option value="MONTHLY">Monthly salary</option>
            <option value="DAILY">Daily wage</option>
            <option value="HOURLY">Hourly wage</option>
          </Select>
        </FormField>
        <FormField name="wageRate" label="Amount (₹)" hint="Per month / day / hour">
          <Input name="wageRate" type="number" min={0} step="1" defaultValue={w?.wageRate ?? ""} />
        </FormField>
        <FormField name="emergencyContact" label="Emergency contact" className="sm:col-span-2">
          <Input name="emergencyContact" defaultValue={w?.emergencyContact ?? ""} placeholder="Name & phone" />
        </FormField>
        <FormField name="notes" label="Private notes" className="sm:col-span-2">
          <Textarea name="notes" rows={2} defaultValue={w?.notes ?? ""} />
        </FormField>
        <Checkbox name="isActive" defaultChecked={w?.isActive ?? true} label="Currently working here" className="sm:col-span-2" />
      </div>
      <div className="space-y-3">
        <ImageInput current={w?.photo} aspect="aspect-[4/5]" />
      </div>
      <fieldset className="grid gap-4 rounded-2xl bg-cream/50 p-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="sr-only">Website profile</legend>
        <Checkbox name="isPublic" defaultChecked={w?.isPublic} label="Show this person in the website's team section" className="sm:col-span-2" />
        <FormField name="publicTitle" label="Title shown on website">
          <Input name="publicTitle" defaultValue={w?.publicTitle ?? ""} placeholder="Head cook" />
        </FormField>
        <FormField name="sortOrder" label="Order">
          <Input name="sortOrder" type="number" min={0} defaultValue={w?.sortOrder ?? 0} />
        </FormField>
        <FormField name="publicBio" label="Short public description" className="sm:col-span-2" hint="Only the name, photo, title and this text are ever shown publicly.">
          <Textarea name="publicBio" rows={2} defaultValue={w?.publicBio ?? ""} maxLength={300} />
        </FormField>
      </fieldset>
      <div className="sm:col-span-2">
        <SubmitButton>{w ? "Save profile" : "Add staff member"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function WorkerButton({ worker }: { worker?: WorkerData }) {
  return (
    <Dialog
      title={worker ? `Edit ${worker.name}` : "Add staff member"}
      wide
      trigger={(open) =>
        worker ? (
          <Button variant="secondary" onClick={open}>
            <Pencil className="size-4" /> Edit profile
          </Button>
        ) : (
          <Button onClick={open}>
            <Plus className="size-4" /> Add staff
          </Button>
        )
      }
    >
      {(close) => <WorkerForm w={worker} onDone={close} />}
    </Dialog>
  );
}
