"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

// Submit button that asks before running something hard to undo, such as
// rejecting a submission. Put it inside the <form> it submits.
export function ConfirmButton({
  confirm,
  children,
  variant = "danger",
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & { confirm: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      disabled={pending || disabled}
      onClick={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
      {...props}
    >
      {children}
    </Button>
  );
}

// Submit button for a plain server-action <form> that greys out while the
// action runs, so a second click doesn't send it twice.
export function SubmitButton({ children, disabled, ...props }: Omit<ComponentProps<typeof Button>, "type">) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} {...props}>
      {children}
    </Button>
  );
}
