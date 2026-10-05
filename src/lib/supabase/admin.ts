import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

// Service-role Supabase client for the few things the anon key can't do:
// creating auth users and the scheduled jobs. It bypasses row level
// security, so only use it on the server, after checking the caller is an
// admin or holds CRON_SECRET, never with user input that picks which rows
// to touch.

export function hasServiceRoleKey(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** The service-role client, or null when SUPABASE_SERVICE_ROLE_KEY isn't set. */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
