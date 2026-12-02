"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Input } from "@/components/ui";
import { saveSettingsAction } from "../settings/actions";

export function GoogleForm({ placeId, reviewUrl }: { placeId: string; reviewUrl: string }) {
  return (
    <ActionForm action={saveSettingsAction} reset={false} className="space-y-4">
      <input type="hidden" name="section" value="google" />
      <FormField name="googlePlaceId" label="Google Place ID">
        <Input name="googlePlaceId" defaultValue={placeId} placeholder="ChIJ…" />
      </FormField>
      <FormField name="googleReviewUrl" label="“Rate us on Google” link" hint="Used when no Place ID is set">
        <Input name="googleReviewUrl" defaultValue={reviewUrl} />
      </FormField>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}
