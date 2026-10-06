import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Icon } from "@/components/ui/icon";
import type { Role } from "@/lib/auth/roles";
import type { CurrentUser } from "@/lib/auth/session";

const SHORT_ROLE: Record<Role, string> = {
  admin: "Administrator",
  research_office: "Research office",
  coordinator: "Coordinator",
  finance: "Finance",
  supervisor: "Supervisor",
  contributor: "Student / faculty",
  viewer: "Read-only",
};

export function initials(name: string) {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

// Signed-in user, role, change password and sign-out, at the foot of the sidebar.
export function AccountMenu({ user }: { user: CurrentUser }) {
  const name = user.fullName ?? user.email ?? "Signed in";
  const action =
    "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-zinc-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-gold";

  return (
    <div className="rounded-lg bg-white/5 p-3">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/90 text-sm font-bold text-ink">
          {initials(name)}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-medium text-white" title={user.email ?? undefined}>
            {name}
          </span>
          <span className="block text-xs text-zinc-400">{SHORT_ROLE[user.role]}</span>
        </span>
      </div>
      <div className="mt-3 flex gap-1">
        <Link href="/account/profile" className={action}>
          <Icon name="users" className="h-3.5 w-3.5" />
          Profile
        </Link>
        <Link href="/account/password" className={action}>
          <Icon name="key" className="h-3.5 w-3.5" />
          Password
        </Link>
        <SignOutButton className={action}>
          <Icon name="logout" className="h-3.5 w-3.5" />
          Sign out
        </SignOutButton>
      </div>
    </div>
  );
}
