"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { applyOps, loadSnapshot } from "@/lib/legacy-import/apply";
import { planImport, type ImportPlan } from "@/lib/legacy-import/plan";
import { readTable, type Table } from "@/lib/legacy-import/read-table";
import { createClient } from "@/lib/supabase/server";

// Uploads go through the Server Action body, which Next caps at 1 MB.
const MAX_BYTES = 900 * 1024;

export type LegacyImportState =
  | {
      ok: boolean;
      message: string;
      mode?: "preview" | "import";
      source?: string;
      plan?: Omit<ImportPlan, "ops"> & { writes: number };
    }
  | undefined;

function view(plan: ImportPlan): Omit<ImportPlan, "ops"> & { writes: number } {
  const { ops, ...rest } = plan;
  return { ...rest, writes: ops.length };
}

function readDefaultYear(form: FormData): number | null | "bad" {
  const raw = String(form.get("default_year") ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : "bad";
}

// The dry run and the import both upload the original file and plan it from
// scratch, so the import never depends on anything the browser kept.
export async function runLegacyImport(_: LegacyImportState, form: FormData): Promise<LegacyImportState> {
  const user = await requirePermission("catalog:edit");
  const mode = form.get("mode") === "import" ? "import" : "preview";

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a .xlsx or .csv file." };
  if (file.size > MAX_BYTES) return { ok: false, message: "That file is over 900 KB. Delete unused sheets or save it as .csv." };
  const defaultYear = readDefaultYear(form);
  if (defaultYear === "bad") return { ok: false, message: "Enter a default year between 1950 and 2100, or leave it blank." };
  let table: Table;
  try {
    table = readTable(file.name, new Uint8Array(await file.arrayBuffer()));
  } catch (err) {
    return { ok: false, message: `Couldn't read ${file.name}: ${err instanceof Error ? err.message : "unknown format"}.` };
  }
  const payload = { table, source: file.name, defaultYear };

  const supabase = await createClient();
  // Plan against the catalog as it is now, for the dry run and again for the import.
  const plan = planImport(payload.table, await loadSnapshot(supabase), {
    source: payload.source,
    defaultYear: payload.defaultYear,
    canPlan: can(user.role, "planning:edit"),
  });
  if (plan.fatal) return { ok: false, message: plan.fatal, mode, source: payload.source, plan: view(plan) };

  if (mode === "preview") {
    const s = plan.summary;
    return {
      ok: true,
      mode,
      message: `Dry run: nothing saved. ${s.imported} of ${s.rows} rows would add or update records, ${s.rejected} would be rejected and ${s.needsReview} need review.`,
      source: payload.source,
      plan: view(plan),
    };
  }

  const result = await applyOps(supabase, plan.ops, user.id);
  revalidatePath("/", "layout");
  if (result.error) {
    return {
      ok: false,
      mode,
      message: `Stopped after ${result.applied} of ${plan.ops.length} writes: ${result.error}. Fix the cause and run the dry run again; finished writes won't be repeated.`,
      plan: view(plan),
    };
  }
  const s = plan.summary;
  return {
    ok: true,
    mode,
    message: `Imported ${payload.source}: ${s.conferencesCreated} new conferences, ${s.editionsCreated} new editions, ${s.deadlinesCreated} deadlines. ${s.rejected} rows rejected.`,
    source: payload.source,
    plan: view(plan),
  };
}
