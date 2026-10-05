import type { ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";

// Drop-in sign-out control. The form uses display: contents, so the button
// lays out as if it sat directly in the parent.
export function SignOutButton({ className, children = "Sign out" }: { className?: string; children?: ReactNode }) {
  return (
    <form action={signOut} className="contents">
      <button
        type="submit"
        className={
          className ??
          "rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-medium text-foreground hover:bg-zinc-50"
        }
      >
        {children}
      </button>
    </form>
  );
}
