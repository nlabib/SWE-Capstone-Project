import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/card";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

export default async function ForbiddenPage() {
  // Not requireUser(): it sends deactivated users here, which would loop.
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.pendingApproval) redirect("/pending");

  return (
    <AuthShell title="No access">
      <Notice tone="warn">
        {user.isActive ? (
          <>
            You&apos;re signed in as {user.email ?? "this user"} ({ROLE_LABELS[user.role]}), which can&apos;t open that
            page. Ask the program coordinator if you need a different role.
          </>
        ) : (
          <>
            The account {user.email ?? "you signed in with"} has been deactivated. Ask the program coordinator to turn
            it back on.
          </>
        )}
      </Notice>
      <div className="mt-6 flex items-center gap-3">
        {user.isActive && (
          <ButtonLink href="/" variant="primary">
            Go to dashboard
          </ButtonLink>
        )}
        <SignOutButton />
      </div>
    </AuthShell>
  );
}
