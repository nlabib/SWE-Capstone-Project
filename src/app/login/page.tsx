import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { safeNextPath } from "@/lib/auth/roles";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to the CCSE Conference Intelligence & Planning Platform."
      footer={
        <>
          New here?{" "}
          <Link href="/signup" className="font-medium text-ink underline underline-offset-2">
            Request access
          </Link>
          . An admin approves new accounts.
        </>
      }
    >
      <LoginForm next={safeNextPath(next)} />
    </AuthShell>
  );
}
