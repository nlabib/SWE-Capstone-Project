"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { Button, type ButtonVariant } from "./button";
import { Icon } from "./icon";

function Submit({ label, pendingLabel, variant }: { label: string; pendingLabel: string; variant: ButtonVariant }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending} aria-disabled={pending}>
      {pending && <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {pending ? pendingLabel : label}
    </Button>
  );
}

/** The result line a server action returns, shown next to the submit button. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`flex items-center gap-1.5 text-sm font-medium ${state.ok ? "text-emerald-700" : "text-red-700"}`}
    >
      <Icon name={state.ok ? "checkCircle" : "alert"} />
      {state.message}
    </p>
  );
}

// Form wired to a server action. Shows the action's message and resets the
// fields after a successful save unless resetOnSuccess is false.
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  children,
  className = "space-y-4",
  variant = "primary",
  resetOnSuccess = true,
  extraActions,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel?: string;
  children: ReactNode;
  className?: string;
  variant?: ButtonVariant;
  resetOnSuccess?: boolean;
  /** More controls beside the submit button, such as a Cancel link. */
  extraActions?: ReactNode;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <div className="col-span-full flex flex-wrap items-center gap-3 pt-1">
        <Submit label={submitLabel} pendingLabel={pendingLabel} variant={variant} />
        {extraActions}
        <FormMessage state={state} />
      </div>
    </form>
  );
}
