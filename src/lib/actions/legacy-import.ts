"use server";

import { revalidatePath } from "next/cache";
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
      plan?: Omit<ImportPlan, "ops"> & { writes: number };
      /** The parsed sheet, posted back by the Import button so the file isn't uploaded twice. */
      payload?: string;
    }
  | undefined;

type Payload = { table: Table; source: string; defaultYear: number | null };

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

export async function runLegacyImport(_: LegacyImportState, form: FormData): Promise<LegacyImportState> {
  const user = await requirePermission("catalog:edit");
  const mode = form.get("mode") === "import" ? "import" : "preview";

  let payload: Payload;
  if (mode === "preview") {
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
    payload = { table, source: file.name, defaultYear };
  } else {
    try {
      payload = JSON.parse(String(form.get("payload")));
      if (!Array.isArray(payload.table) || typeof payload.source !== "string") throw new Error();
    } catch {
      return { ok: false, message: "The preview expired. Choose the file and run the dry run again." };
    }
  }

  const supabase = await createClient();
  // Plan against the catalog as it is now, for the dry run and again for the import.
  const plan = planImport(payload.table, await loadSnapshot(supabase), {
    source: payload.source,
    defaultYear: payload.defaultYear,
  });
  if (plan.fatal) return { ok: false, message: plan.fatal, mode, plan: view(plan) };

  if (mode === "preview") {
    const s = plan.summary;
    return {
      ok: true,
      mode,
      message: `Dry run: nothing saved. ${s.imported} of ${s.rows} rows would add or update records, ${s.rejected} would be rejected and ${s.needsReview} need review.`,
      plan: view(plan),
      payload: JSON.stringify(payload),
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
    plan: view(plan),
  };
}
