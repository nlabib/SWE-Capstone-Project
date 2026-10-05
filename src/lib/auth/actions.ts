"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/admin/lists";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeNextPath } from "./roles";

export type SignInState = { error?: string; email?: string } | undefined;

export async function signIn(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(formData.get("next"));

  if (!email || !password) {
    return { error: "Enter your email and password.", email };
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { error: "Sign-in is not configured on this server.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Don't reveal whether the email exists.
    return { error: "Incorrect email or password.", email };
  }

  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export type PasswordState = { ok: boolean; message: string } | undefined;

export async function changePassword(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  const problem = passwordProblem(next, confirm);
  if (problem) return { ok: false, message: problem };
  if (next === current) return { ok: false, message: "Choose a password different from the current one." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  if (typeof email !== "string") return { ok: false, message: "Sign in again, then retry." };

  // Check the current password before changing it, so an unattended
  // signed-in browser can't be used to take over the account.
  const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: current });
  if (checkError) return { ok: false, message: "Your current password is incorrect." };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Password changed." };
}

export type SignUpState = { ok: boolean; message: string; email?: string; fullName?: string } | undefined;

// Public sign-up. The account is created inactive and pending (the database
// sets that), so the person can't see anything until an admin approves them.
export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");
  const keep = { email, fullName };

  if (!fullName) return { ok: false, message: "Enter your name.", ...keep };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Enter a valid email address.", ...keep };
  const problem = passwordProblem(password, confirm);
  if (problem) return { ok: false, message: problem, ...keep };
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { ok: false, message: "Sign-up is not configured on this server.", ...keep };
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  if (admin) {
    // With the service key, skip the confirmation email: an admin vets every
    // account before it can do anything anyway.
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) {
      return {
        ok: false,
        message: error.code === "email_exists" ? "That email already has an account. Sign in instead." : error.message,
        ...keep,
      };
    }
    await supabase.auth.signInWithPassword({ email, password });
    redirect("/pending");
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) {
    return {
      ok: false,
      message: error.code === "user_already_exists" ? "That email already has an account. Sign in instead." : error.message,
      ...keep,
    };
  }
  if (data.session) redirect("/pending");
  return {
    ok: true,
    message: "Check your email and confirm your address. An admin then needs to approve your account before you can sign in.",
  };
}
