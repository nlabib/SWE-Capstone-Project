import "server-only";
import { createClient } from "@/lib/supabase/server";

// Reads for the admin screens. Unlike src/lib/data.ts these include inactive
// rows, so admins can switch them back on.

async function run<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}

export async function listUsers() {
  const supabase = await createClient();
  return run(
    supabase
      .from("profiles")
      .select("id, email, full_name, role, center_id, is_active, pending_approval, created_at, centers(code)")
      .order("is_active", { ascending: false })
      .order("email"),
  );
}

export async function listAllCenters() {
  const supabase = await createClient();
  return run(supabase.from("centers").select("id, code, name, is_active").order("code"));
}

export async function listAllThemes() {
  const supabase = await createClient();
  return run(
    supabase.from("themes").select("id, name, description, sort_order, is_active").order("sort_order").order("name"),
  );
}

export async function listAllPlanningStatuses() {
  const supabase = await createClient();
  return run(supabase.from("planning_statuses").select("code, label, sort_order, is_active").order("sort_order"));
}

export async function listAllDeadlineTypes() {
  const supabase = await createClient();
  return run(supabase.from("deadline_types").select("code, label, sort_order, is_active").order("sort_order"));
}

export async function countPendingUsers() {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("pending_approval", true);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
