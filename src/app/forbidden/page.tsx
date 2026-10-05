import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

export default async function ForbiddenPage() {
  // Not requireUser(): it sends deactivated users here, which would loop.
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.pendingApproval) redirect("/pending");

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 p-8 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">No access</h1>
        <p className="mt-2 text-sm text-zinc-500">
          {user.isActive ? (
            <>
              You&apos;re signed in as {user.email ?? "this user"} (
              {ROLE_LABELS[user.role]}), which can&apos;t open that page.
            </>
          ) : (
            <>
              The account {user.email ?? "you signed in with"} has been
              deactivated. Ask the program coordinator to turn it back on.
            </>
          )}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Go to dashboard
          </Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
