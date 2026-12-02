"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Input, Select, Textarea } from "@/components/ui";
import { createBookingAction } from "../actions";

const TIMES = ["07:30", "08:30", "09:30", "12:30", "13:00", "13:30", "14:00", "17:30", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30"];
const label = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 || 12}:${t.slice(3)} ${h >= 12 ? "PM" : "AM"}`;
};

export function BookingForm({ min, max, user }: { min: string; max: string; user: { name: string; phone: string; email: string } | null }) {
  return (
    <ActionForm action={createBookingAction} className="grid gap-4 sm:grid-cols-2">
      <FormField name="date" label="Date">
        <Input name="date" type="date" min={min} max={max} defaultValue={min} required />
      </FormField>
      <FormField name="time" label="Time">
        <Select name="time" defaultValue="19:30">
          {TIMES.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField name="partySize" label="Guests">
        <Input name="partySize" type="number" min={1} max={60} defaultValue={2} required />
      </FormField>
      <FormField name="occasion" label="Occasion (optional)">
        <Input name="occasion" placeholder="Birthday, family dinner…" />
      </FormField>
      <FormField name="name" label="Your name">
        <Input name="name" defaultValue={user?.name} autoComplete="name" required />
      </FormField>
      <FormField name="phone" label="Mobile number">
        <Input name="phone" type="tel" defaultValue={user?.phone} autoComplete="tel" required />
      </FormField>
      <FormField name="email" label="Email (optional)" className="sm:col-span-2">
        <Input name="email" type="email" defaultValue={user?.email} autoComplete="email" />
      </FormField>
      <FormField name="notes" label="Anything we should know?" className="sm:col-span-2">
        <Textarea name="notes" rows={3} placeholder="High chair, seating preference, special requests…" />
      </FormField>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="sm:col-span-2">
        <SubmitButton size="lg" className="w-full" pendingText="Sending request…">
          Request booking
        </SubmitButton>
        <p className="mt-3 text-center text-[12.5px] text-muted">A booking is confirmed only after we call or message you.</p>
      </div>
    </ActionForm>
  );
}
