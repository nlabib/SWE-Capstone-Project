import type { Metadata } from "next";
import Link from "next/link";
import { safeNextPath } from "@/lib/auth/roles";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · CCSE CIPP" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 p-8 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-zinc-500">
          CCSE Conference Intelligence &amp; Planning Platform
        </p>
        <LoginForm next={safeNextPath(next)} />
        <p className="mt-6 text-sm text-zinc-500">
          New here?{" "}
          <Link href="/signup" className="font-medium text-zinc-900 underline dark:text-zinc-100">
            Request access
          </Link>
          . An admin approves new accounts.
        </p>
      </div>
    </main>
  );
}
