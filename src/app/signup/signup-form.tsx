"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { MIN_PASSWORD_LENGTH } from "@/lib/admin/lists";
import { signUp } from "@/lib/auth/actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, undefined);

  if (state?.ok) {
    return (
      <div role="status">
        <Notice tone="success">{state.message}</Notice>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <Field label="Full name">
        <Input name="full_name" autoComplete="name" required autoFocus defaultValue={state?.fullName} />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required defaultValue={state?.email} placeholder="you@kennesaw.edu" />
      </Field>
      <Field label="Password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} />
      </Field>
      <Field label="Confirm password">
        <Input name="confirm_password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} />
      </Field>
      {state && !state.ok && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-red-700">
          <Icon name="alert" />
          {state.message}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={pending} size="lg" className="w-full">
        {pending ? "Creating account…" : "Request access"}
      </Button>
    </form>
  );
}
