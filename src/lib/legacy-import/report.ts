// Outputs for a plan: the per-row log as CSV (the rejected/ambiguous row log
// from SCRUM-29) and the writes as one SQL transaction for running the import
// from the Supabase SQL editor.

import { toCsv } from "../csv.ts";
import type { ImportPlan, Op } from "./plan.ts";

const OUTCOME_LABELS = { new: "New", updated: "Updated", unchanged: "Unchanged", rejected: "Rejected" } as const;

/** One line per issue (or one line per row with none). */
export function rowLogCsv(plan: ImportPlan): string {
  const lines: (string | number | null)[][] = [];
  for (const r of plan.rows) {
    const base = [r.rowNumber, r.name, r.year, OUTCOME_LABELS[r.outcome], r.changes.join("; ")];
    if (!r.issues.length) lines.push([...base, null, null]);
    for (const i of r.issues) lines.push([...base, i.level, i.message]);
  }
  return toCsv(["Sheet row", "Conference", "Year", "Outcome", "Changes", "Issue level", "Issue"], lines);
}

function literal(v: unknown): string {
  if (v == null) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

export function opsToSql(ops: Op[]): string {
  const out = ["begin;"];
  for (const op of ops) {
    if (op.kind === "insert") {
      const cols = Object.keys(op.row);
      out.push(`insert into public.${op.table} (${cols.join(", ")}) values (${cols.map((c) => literal(op.row[c])).join(", ")});`);
    } else {
      const sets = Object.entries(op.set).map(([k, v]) => `${k} = ${literal(v)}`);
      out.push(`update public.${op.table} set ${sets.join(", ")} where id = ${literal(op.id)};`);
    }
  }
  out.push("commit;");
  return out.join("\n") + "\n";
}
