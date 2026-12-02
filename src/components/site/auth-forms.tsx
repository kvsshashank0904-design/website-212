"use client";

import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Input } from "@/components/ui";
import { loginAction, registerAction, adminLoginAction } from "@/app/(site)/actions";

export function LoginForm({ next, admin }: { next?: string; admin?: boolean }) {
  return (
    <ActionForm action={admin ? adminLoginAction : loginAction} reset={false} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormField name="email" label="Email">
        <Input name="email" type="email" autoComplete="username" required autoFocus />
      </FormField>
      <FormField name="password" label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </FormField>
      <SubmitButton size="lg" className="w-full" pendingText="Signing in…">
        Sign in
      </SubmitButton>
    </ActionForm>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  return (
    <ActionForm action={registerAction} reset={false} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormField name="name" label="Full name">
        <Input name="name" autoComplete="name" required />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="email" label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </FormField>
        <FormField name="phone" label="Mobile number">
          <Input name="phone" type="tel" autoComplete="tel" required />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="password" label="Password" hint="At least 8 characters">
          <Input name="password" type="password" autoComplete="new-password" required />
        </FormField>
        <FormField name="confirm" label="Confirm password">
          <Input name="confirm" type="password" autoComplete="new-password" required />
        </FormField>
      </div>
      <SubmitButton size="lg" className="w-full" pendingText="Creating account…">
        Create account
      </SubmitButton>
    </ActionForm>
  );
}
