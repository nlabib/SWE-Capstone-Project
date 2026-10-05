import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Waiting for approval · CCSE CIPP" };

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.isActive) redirect("/");
  if (!user.pendingApproval) redirect("/forbidden");

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 p-8 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">Waiting for approval</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Thanks, {user.fullName ?? user.email}. Your account has been created, and the program coordinator needs to
          approve it before you can use the platform. Check back later and sign in again once you&apos;ve been approved.
        </p>
        <div className="mt-6">
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
