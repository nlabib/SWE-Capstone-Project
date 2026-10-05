import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Notice } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Waiting for approval" };

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.isActive) redirect("/");
  if (!user.pendingApproval) redirect("/forbidden");

  return (
    <AuthShell title="Waiting for approval" description={`Thanks, ${user.fullName ?? user.email}. Your account has been created.`}>
      <Notice>
        The program coordinator needs to approve your account before you can use the platform. Check back later and sign
        in again once you&apos;ve been approved.
      </Notice>
      <div className="mt-6">
        <SignOutButton />
      </div>
    </AuthShell>
  );
}
