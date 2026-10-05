// Reads the catalog snapshot planImport needs and applies a plan's writes
// through a Supabase client (the signed-in admin's in the app, or a
// service-role client in scripts/legacy-import.ts).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types.ts";
import type { Op, Snapshot } from "./plan.ts";

type Client = SupabaseClient<Database>;

const PAGE = 1000;

async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

export async function loadSnapshot(supabase: Client): Promise<Snapshot> {
  const [centers, themes, deadlineTypes, planningStatuses, conferences, editions, conferenceThemes, centerInterests, deadlines, sources, planningRecords] =
    await Promise.all([
      all((a, b) => supabase.from("centers").select("id, code, name").order("code").range(a, b)),
      all((a, b) => supabase.from("themes").select("id, name").order("name").range(a, b)),
      all((a, b) => supabase.from("deadline_types").select("code, label").order("code").range(a, b)),
      all((a, b) => supabase.from("planning_statuses").select("code, label").order("code").range(a, b)),
      all((a, b) =>
        supabase
          .from("conferences")
          .select("id, name, acronym, organizer, official_website, official_domain, description, audience, orientation, notes")
          .is("deleted_at", null)
          .order("id")
          .range(a, b),
      ),
      all((a, b) =>
        supabase
          .from("conference_editions")
          .select(
            "id, conference_id, year, start_date, end_date, venue, city, region, country, format, edition_url, registration_cost, estimated_travel_cost, estimated_lodging_cost, estimated_total_cost, notes",
          )
          .is("deleted_at", null)
          .order("id")
          .range(a, b),
      ),
      all((a, b) => supabase.from("conference_themes").select("conference_id, theme_id").order("conference_id").range(a, b)),
      all((a, b) => supabase.from("conference_center_interests").select("conference_id, center_id").order("conference_id").range(a, b)),
      all((a, b) => supabase.from("deadlines").select("edition_id, deadline_type, due_date").order("id").range(a, b)),
      all((a, b) => supabase.from("source_evidence").select("conference_id, edition_id, url").order("id").range(a, b)),
      all((a, b) => supabase.from("planning_records").select("edition_id, center_id, status_code").order("id").range(a, b)),
    ]);
  return { centers, themes, deadlineTypes, planningStatuses, conferences, editions, conferenceThemes, centerInterests, deadlines, sources, planningRecords };
}

export type ApplyResult = { applied: number; error: string | null };

/**
 * Runs the writes in order (parents first). Stops at the first error. Every
 * write fills blanks or adds missing rows, so after fixing the cause, a fresh
 * dry run and import picks up where this one stopped.
 */
export async function applyOps(supabase: Client, ops: Op[], actorId: string | null): Promise<ApplyResult> {
  let applied = 0;
  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.kind === "update") {
      const { data, error } = await supabase.from(op.table).update(op.set as never).eq("id", op.id).select("id");
      if (error) return { applied, error: `${op.table} ${op.id}: ${error.message}` };
      // Row-level security turns a forbidden update into "0 rows", not an error.
      if (!data?.length) return { applied, error: `${op.table} ${op.id}: not updated (deleted, or not allowed for your role)` };
      applied++;
      i++;
      continue;
    }
    // Batch consecutive inserts into the same table.
    const batch: Record<string, unknown>[] = [];
    while (i < ops.length && batch.length < 200) {
      const next = ops[i];
      if (next.kind !== "insert" || next.table !== op.table) break;
      const withActor = op.table === "conferences" || op.table === "conference_editions" ? { ...next.row, created_by: actorId } : next.row;
      batch.push(withActor);
      i++;
    }
    const { error } = await supabase.from(op.table).insert(batch as never);
    if (error) return { applied, error: `${op.table}: ${error.message}` };
    applied += batch.length;
  }
  return { applied, error: null };
}
