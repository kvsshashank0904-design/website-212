"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Input, Select, Textarea } from "@/components/ui";
import { contactAction } from "@/app/(site)/actions";

export function ContactForm({ defaultType = "GENERAL" }: { defaultType?: "GENERAL" | "CATERING" | "MESS" | "PG" }) {
  return (
    <ActionForm action={contactAction} className="grid gap-4 sm:grid-cols-2">
      <FormField name="name" label="Your name">
        <Input name="name" autoComplete="name" required />
      </FormField>
      <FormField name="phone" label="Mobile number">
        <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" required />
      </FormField>
      <FormField name="email" label="Email (optional)">
        <Input name="email" type="email" autoComplete="email" />
      </FormField>
      <FormField name="type" label="About">
        <Select name="type" defaultValue={defaultType}>
          <option value="GENERAL">General question</option>
          <option value="CATERING">Catering / bulk order</option>
          <option value="MESS">Students&rsquo; mess</option>
          <option value="PG">PG accommodation</option>
        </Select>
      </FormField>
      <FormField name="message" label="Message" className="sm:col-span-2">
        <Textarea name="message" rows={4} required />
      </FormField>
      {/* honeypot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="sm:col-span-2">
        <SubmitButton size="lg" pendingText="Sending…">
          Send message
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
