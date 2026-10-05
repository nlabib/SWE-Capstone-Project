// Command-line legacy import (SCRUM-29): the same planner as Admin > Import
// legacy list, for running outside the app.
//
//   npx tsx scripts/legacy-import.ts "CAC Conference List 2026.xlsx"            dry run, writes the row log
//   npx tsx scripts/legacy-import.ts list.xlsx --year 2026 --sql import.sql     also writes the import as SQL
//   npx tsx scripts/legacy-import.ts list.xlsx --commit                         imports
//
// It reads the catalog with NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and
// SUPABASE_SERVICE_ROLE_KEY. Without database access, save the output of
// --print-snapshot-sql (run in the Supabase SQL editor) to a file and pass it
// with --snapshot; then run the --sql file in the SQL editor to import.

import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types.ts";
import { applyOps, loadSnapshot } from "../src/lib/legacy-import/apply.ts";
import { planImport, type Snapshot } from "../src/lib/legacy-import/plan.ts";
import { readTable } from "../src/lib/legacy-import/read-table.ts";
import { opsToSql, rowLogCsv } from "../src/lib/legacy-import/report.ts";

const SNAPSHOT_SQL = `select json_build_object(
  'centers', (select coalesce(json_agg(t), '[]') from (select id, code, name from public.centers) t),
  'themes', (select coalesce(json_agg(t), '[]') from (select id, name from public.themes) t),
  'deadlineTypes', (select coalesce(json_agg(t), '[]') from (select code, label from public.deadline_types) t),
  'planningStatuses', (select coalesce(json_agg(t), '[]') from (select code, label from public.planning_statuses) t),
  'conferences', (select coalesce(json_agg(t), '[]') from (select id, name, acronym, organizer, official_website, official_domain, description, audience, orientation, notes from public.conferences where deleted_at is null) t),
  'editions', (select coalesce(json_agg(t), '[]') from (select id, conference_id, year, start_date, end_date, venue, city, region, country, format, edition_url, registration_cost, estimated_travel_cost, estimated_lodging_cost, estimated_total_cost, notes from public.conference_editions where deleted_at is null) t),
  'conferenceThemes', (select coalesce(json_agg(t), '[]') from (select conference_id, theme_id from public.conference_themes) t),
  'centerInterests', (select coalesce(json_agg(t), '[]') from (select conference_id, center_id from public.conference_center_interests) t),
  'deadlines', (select coalesce(json_agg(t), '[]') from (select edition_id, deadline_type, due_date from public.deadlines) t),
  'sources', (select coalesce(json_agg(t), '[]') from (select conference_id, edition_id, url from public.source_evidence) t),
  'planningRecords', (select coalesce(json_agg(t), '[]') from (select edition_id, center_id, status_code from public.planning_records) t)
) as snapshot;`;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  if (process.argv.includes("--print-snapshot-sql")) {
    console.log(SNAPSHOT_SQL);
    return;
  }
  const file = process.argv[2];
  if (!file || file.startsWith("--")) {
    console.error("Usage: npx tsx scripts/legacy-import.ts <file.xlsx|file.csv> [--year 2026] [--snapshot snapshot.json] [--sql out.sql] [--log out.csv] [--commit]");
    process.exit(2);
  }
  const commit = process.argv.includes("--commit");
  const yearArg = arg("--year");
  const defaultYear = yearArg ? Number(yearArg) : null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase = url && key ? createClient<Database>(url, key, { auth: { persistSession: false } }) : null;

  const snapshotFile = arg("--snapshot");
  let snapshot: Snapshot;
  if (snapshotFile) {
    const json = JSON.parse(readFileSync(snapshotFile, "utf8"));
    snapshot = json.snapshot ?? json[0]?.snapshot ?? json;
  } else if (supabase) {
    snapshot = await loadSnapshot(supabase);
  } else {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or pass --snapshot (see --print-snapshot-sql).");
    process.exit(2);
  }

  const source = basename(file);
  const plan = planImport(readTable(file, readFileSync(file)), snapshot, { source, defaultYear });
  if (plan.fatal) {
    console.error(plan.fatal);
    process.exit(1);
  }

  console.log(`Header row ${plan.headerRow}. Columns:`);
  for (const c of plan.columns.filter((c) => c.header.trim())) console.log(`  ${c.header} -> ${c.field ?? "notes"}`);
  console.log("\nRows that need a look:");
  for (const r of plan.rows.filter((r) => r.issues.some((i) => i.level !== "info"))) {
    console.log(`  row ${r.rowNumber} ${r.name ?? "(no name)"} ${r.year ?? ""} [${r.outcome}]`);
    for (const i of r.issues.filter((i) => i.level !== "info")) console.log(`    ${i.level}: ${i.message}`);
  }
  console.log("\nSummary:", plan.summary, `\nWrites: ${plan.ops.length}`);

  const log = arg("--log") ?? `${file.replace(/\.[^.]+$/, "")}.import-log.csv`;
  writeFileSync(log, rowLogCsv(plan));
  console.log(`Row log: ${log}`);
  const sqlFile = arg("--sql");
  if (sqlFile) {
    writeFileSync(sqlFile, opsToSql(plan.ops));
    console.log(`SQL: ${sqlFile}`);
  }

  if (!commit) {
    console.log("Dry run only. Add --commit to import.");
    return;
  }
  if (!supabase) {
    console.error("--commit needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(2);
  }
  const result = await applyOps(supabase, plan.ops, null);
  if (result.error) {
    console.error(`Stopped after ${result.applied} of ${plan.ops.length} writes: ${result.error}`);
    process.exit(1);
  }
  console.log(`Imported: ${result.applied} writes.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
