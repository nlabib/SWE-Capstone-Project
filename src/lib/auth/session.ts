import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, isRole, type Permission, type Role } from "./roles";

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: Role;
  // False when an admin has deactivated the account. The database then
  // grants no access (private.current_app_role() returns null), so the app
  // treats the user the same way.
  isActive: boolean;
  // True from self sign-up until an admin approves or rejects the account.
  pendingApproval: boolean;
};

// The signed-in user and their role, or null. Cached per request, so pages,
// layouts and actions can all call it.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  // Role lives in public.profiles (owned by the database migrations). If the
  // row or table is missing, fall back to the least-privileged role.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_active, pending_approval")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: profile?.full_name ?? null,
    role: isRole(profile?.role) ? profile.role : "viewer",
    isActive: profile?.is_active !== false,
    pendingApproval: profile?.pending_approval === true,
  };
});

// Use at the top of a page, layout or server action that needs a signed-in,
// active user.
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isActive) redirect(user.pendingApproval ? "/pending" : "/forbidden");
  return user;
}

// Use where only some roles are allowed, e.g. requireRole("admin").
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/forbidden");
  return user;
}

// Use where a specific action is gated, e.g. requirePermission("catalog:edit").
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/forbidden");
  return user;
}
