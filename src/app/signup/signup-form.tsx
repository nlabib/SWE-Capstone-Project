"use client";

import { useActionState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/admin/lists";
import { signUp } from "@/lib/auth/actions";

const input =
  "rounded-md border border-zinc-300 bg-transparent px-3 py-2 font-normal outline-none focus:border-zinc-900 dark:border-zinc-700 dark:focus:border-zinc-100";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, undefined);

  if (state?.ok) {
    return (
      <p role="status" className="mt-6 text-sm">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Full name
        <input name="full_name" autoComplete="name" required defaultValue={state?.fullName} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.email} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Password
        <input name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} className={input} />
        <span className="text-xs font-normal text-zinc-500">At least {MIN_PASSWORD_LENGTH} characters.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Confirm password
        <input name="confirm_password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} className={input} />
      </label>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {pending ? "Creating account…" : "Request access"}
      </button>
    </form>
  );
}
