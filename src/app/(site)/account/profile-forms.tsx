"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Card, Input, Textarea } from "@/components/ui";
import { changePasswordAction, updateProfileAction } from "../actions";

export function ProfileForms({ user }: { user: { name: string; email: string; phone: string; address: string } }) {
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-lg font-bold tracking-tight">Profile</h2>
        <p className="mb-5 text-[13px] text-muted">{user.email}</p>
        <ActionForm action={updateProfileAction} reset={false} className="space-y-4">
          <FormField name="name" label="Name">
            <Input name="name" defaultValue={user.name} autoComplete="name" />
          </FormField>
          <FormField name="phone" label="Mobile">
            <Input name="phone" defaultValue={user.phone} type="tel" autoComplete="tel" />
          </FormField>
          <FormField name="address" label="Delivery address" hint="Used to pre-fill delivery orders">
            <Textarea name="address" defaultValue={user.address} rows={2} autoComplete="street-address" />
          </FormField>
          <SubmitButton>Save profile</SubmitButton>
        </ActionForm>
      </Card>
      <Card className="p-6">
        <h2 className="mb-5 text-lg font-bold tracking-tight">Change password</h2>
        <ActionForm action={changePasswordAction} className="space-y-4">
          <FormField name="current" label="Current password">
            <Input name="current" type="password" autoComplete="current-password" />
          </FormField>
          <FormField name="password" label="New password">
            <Input name="password" type="password" autoComplete="new-password" />
          </FormField>
          <FormField name="confirm" label="Confirm new password">
            <Input name="confirm" type="password" autoComplete="new-password" />
          </FormField>
          <SubmitButton variant="secondary">Update password</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
