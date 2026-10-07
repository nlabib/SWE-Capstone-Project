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

export async function listAllCriteria() {
  const supabase = await createClient();
  return run(
    supabase
      .from("evaluation_criteria")
      .select("id, name, description, center_id, weight, sort_order, is_active")
      .order("sort_order")
      .order("name"),
  );
}

export async function listAllAlertConfigurations() {
  const supabase = await createClient();
  return run(
    supabase
      .from("alert_configurations")
      .select("id, name, kind, reminder_days, center_id, theme_id, deadline_type, is_enabled")
      .order("kind")
      .order("name"),
  );
}

export const AUDIT_PAGE_SIZE = 50;

/** Audit log rows, newest first, optionally for one table or one record. */
export async function listAuditLog({ table, record, page = 0 }: { table?: string; record?: string; page?: number }) {
  const supabase = await createClient();
  let q = supabase
    .from("audit_log")
    .select("id, actor_id, table_name, record_id, action, changed_fields, created_at, profiles(full_name, email)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(page * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE + AUDIT_PAGE_SIZE);
  if (table) q = q.eq("table_name", table);
  if (record) q = q.eq("record_id", record);
  return run(q);
}
