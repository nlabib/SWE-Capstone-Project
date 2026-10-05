import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import type { CurrentUser } from "@/lib/auth/session";

// Signed-in user, role and sign-out for the top bar.
export function AccountMenu({ user }: { user: CurrentUser }) {
  const name = user.fullName ?? user.email ?? "Signed in";
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-right text-sm leading-tight sm:block">
        <span className="block font-medium">{name}</span>
        <span className="block text-xs text-muted">
          {ROLE_LABELS[user.role]} ·{" "}
          <Link href="/account/password" className="underline hover:text-foreground">
            Change password
          </Link>
        </span>
      </span>
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-zinc-200 text-sm font-bold">
        {initials}
      </span>
      <SignOutButton className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium hover:bg-zinc-50" />
    </div>
  );
}
