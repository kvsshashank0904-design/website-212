"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, Input, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/forms";
import { pgApplyAction } from "../../actions";

const fileClass = "block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-cream file:px-3 file:py-2 file:text-[13px] file:font-semibold";
const MAX_TOTAL = 4 * 1024 * 1024; // keeps the request under hosting body limits

export function ApplyForm({ today, roomTypes, terms, phone }: { today: string; roomTypes: string[]; terms: string | null; phone: string | null }) {
  const [done, setDone] = useState<ActionResult["data"] | null>(null);
  const [sizeError, setSizeError] = useState("");

  if (done)
    return (
      <div className="rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
        <CheckCircle2 className="size-10 text-leaf" />
        <h2 className="display mt-3 text-4xl">Application received</h2>
        <p className="mt-2 text-ink-soft">
          Thanks {done.name}. We&rsquo;ll review it and call you about room availability, the monthly fee and advance. Admission is confirmed only after review.
        </p>
        <p className="mt-5 inline-block rounded-2xl bg-cream px-5 py-3 font-mono text-2xl font-extrabold tracking-wider">{done.code}</p>
        <p className="mt-3 text-[13px] text-muted">Quote this reference when you contact us{phone ? ` (${phone})` : ""}.</p>
      </div>
    );

  return (
    <ActionForm action={pgApplyAction} reset={false} quiet onSuccess={(r) => setDone(r.data ?? null)} className="space-y-8 rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-[15px] font-bold">Student details</legend>
        <FormField name="fullName" label="Full name *" className="sm:col-span-2">
          <Input name="fullName" autoComplete="name" required />
        </FormField>
        <FormField name="phone" label="Mobile number *">
          <Input name="phone" type="tel" autoComplete="tel" required />
        </FormField>
        <FormField name="email" label="Email">
          <Input name="email" type="email" autoComplete="email" />
        </FormField>
        <FormField name="gender" label="Gender *">
          <Select name="gender" defaultValue="" required>
            <option value="" disabled>
              Choose…
            </option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </Select>
        </FormField>
        <FormField name="dateOfBirth" label="Date of birth">
          <Input name="dateOfBirth" type="date" max={today} />
        </FormField>
        <FormField name="bloodGroup" label="Blood group">
          <Select name="bloodGroup" defaultValue="">
            <option value="">Don&rsquo;t know</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="course" label="Course / year">
          <Input name="course" placeholder="e.g. B.Com 2nd year" />
        </FormField>
        <FormField name="institution" label="College / institution" className="sm:col-span-2">
          <Input name="institution" />
        </FormField>
        <FormField name="permanentAddress" label="Permanent address *" className="sm:col-span-2">
          <Textarea name="permanentAddress" rows={3} required />
        </FormField>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-[15px] font-bold">Parent / guardian</legend>
        <FormField name="guardianName" label="Name *">
          <Input name="guardianName" required />
        </FormField>
        <FormField name="guardianPhone" label="Mobile number *">
          <Input name="guardianPhone" type="tel" required />
        </FormField>
        <FormField name="emergencyContact" label="Another emergency contact (name & number)" className="sm:col-span-2">
          <Input name="emergencyContact" />
        </FormField>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-[15px] font-bold">Stay</legend>
        <FormField name="roomPreference" label="Room preference">
          <Select name="roomPreference" defaultValue="">
            <option value="">No preference</option>
            {roomTypes.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="preferredMoveIn" label="Preferred move-in date">
          <Input name="preferredMoveIn" type="date" min={today} />
        </FormField>
        <p className="text-[13px] text-muted sm:col-span-2">The monthly fee and advance are confirmed by us after review, based on the room allotted.</p>
      </fieldset>

      <fieldset
        className="grid gap-4 sm:grid-cols-3"
        onChange={(e) => {
          const form = (e.currentTarget as HTMLFieldSetElement).form;
          if (!form) return;
          const total = ["idDoc", "photo", "otherDoc"].reduce((t, n) => t + (((form.elements.namedItem(n) as HTMLInputElement)?.files?.[0]?.size) ?? 0), 0);
          setSizeError(total > MAX_TOTAL ? "Files are too large together — please keep the total under 4 MB (phone photos can be reduced)." : "");
        }}
      >
        <legend className="mb-3 text-[15px] font-bold">Documents (optional now, needed at admission)</legend>
        <FormField name="idDoc" label="ID proof (photo/PDF)">
          <input name="idDoc" type="file" accept="image/*,application/pdf" className={fileClass} />
        </FormField>
        <FormField name="photo" label="Passport photo">
          <input name="photo" type="file" accept="image/*" className={fileClass} />
        </FormField>
        <FormField name="otherDoc" label="College ID / other">
          <input name="otherDoc" type="file" accept="image/*,application/pdf" className={fileClass} />
        </FormField>
        <p className="text-[12.5px] text-muted sm:col-span-3">Documents are stored privately and only the owner can view them. Please don&rsquo;t upload anything you aren&rsquo;t asked for.</p>
        {sizeError ? <p className="text-[13px] font-semibold text-danger sm:col-span-3">{sizeError}</p> : null}
      </fieldset>

      {terms ? <div className="max-h-48 overflow-y-auto whitespace-pre-line rounded-xl bg-cream/60 p-4 text-[13px] text-ink-soft">{terms}</div> : null}
      <FormField name="terms" label="">
        <Checkbox name="terms" label="I confirm these details are correct and I accept the PG terms and house rules" required />
      </FormField>
      <SubmitButton size="lg" className="w-full" disabled={!!sizeError} pendingText="Submitting…">
        Submit application
      </SubmitButton>
    </ActionForm>
  );
}
