"use client";

import { startTransition, useActionState, useState } from "react";
import { runLegacyImport, type LegacyImportState } from "@/lib/actions/legacy-import";
import { FIELD_LABELS, fieldTarget, type Field } from "@/lib/legacy-import/columns";
import type { ImportPlan, Outcome, RowResult } from "@/lib/legacy-import/plan";
import { rowLogCsv } from "@/lib/legacy-import/report";
import { FormMessage } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Notice, Stat } from "@/components/ui/card";
import { Field as FormField, Input } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";

const OUTCOME: Record<Outcome, { label: string; tone: "green" | "blue" | "gray" | "red" }> = {
  new: { label: "New", tone: "green" },
  updated: { label: "Updated", tone: "blue" },
  unchanged: { label: "Unchanged", tone: "gray" },
  rejected: { label: "Rejected", tone: "red" },
};

const TARGET_LABELS = { conference: "Conference", edition: "Edition", deadline: "Deadline", planning: "Planning record" } as const;

function fieldLabel(field: Field, deadlineLabels: Record<string, string>) {
  if (field.startsWith("deadline:")) {
    const code = field.slice("deadline:".length);
    return `${deadlineLabels[code] ?? code} deadline`;
  }
  return FIELD_LABELS[field] ?? field;
}

type Filter = "all" | "review" | "rejected";

function needsReview(r: RowResult) {
  return r.outcome !== "rejected" && r.issues.some((i) => i.level === "warning");
}

function downloadLog(plan: Omit<ImportPlan, "ops">, source: string) {
  const blob = new Blob([rowLogCsv({ ...plan, ops: [] })], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `import-log-${source.replace(/\.[^.]+$/, "")}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function LegacyImportForm({ deadlineLabels }: { deadlineLabels: Record<string, string> }) {
  const [state, action, pending] = useActionState<LegacyImportState, FormData>(runLegacyImport, undefined);
  const [filter, setFilter] = useState<Filter>("all");
  // The form clears after each submit, so keep what was previewed for the Import button.
  const [previewed, setPreviewed] = useState<{ file: File; year: string } | null>(null);
  const plan = state?.plan;
  const source = state?.source ?? "legacy-list";

  function preview(form: FormData) {
    const file = form.get("file");
    setPreviewed(file instanceof File && file.size > 0 ? { file, year: String(form.get("default_year") ?? "") } : null);
    action(form);
  }

  function runImport() {
    if (!previewed) return;
    const form = new FormData();
    form.set("mode", "import");
    form.set("file", previewed.file);
    form.set("default_year", previewed.year);
    startTransition(() => action(form));
  }

  const rows = (plan?.rows ?? []).filter((r) =>
    filter === "all" ? true : filter === "rejected" ? r.outcome === "rejected" : needsReview(r),
  );

  return (
    <div className="space-y-4">
      <Card title="Step 1: Dry run" description="Check the file first. Nothing is saved.">
        <form action={preview} className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <input type="hidden" name="mode" value="preview" />
          <FormField label="Legacy spreadsheet" hint="The CAC conference list as .xlsx (first sheet is read) or .csv, up to 900 KB.">
            <Input type="file" name="file" className="file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1 file:text-sm file:font-medium hover:file:bg-zinc-200" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
          </FormField>
          <FormField label="Default year (optional)" hint="Used only for rows with no year or dates at all. Leave blank to keep those as conferences without an edition.">
            <Input type="number" name="default_year" min={1950} max={2100} placeholder="e.g. 2026" />
          </FormField>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-full">
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Working…" : "Run dry run"}
            </Button>
            <span className="text-xs text-muted">Nothing is saved until you press Import below.</span>
          </div>
        </form>
      </Card>

      {state && <FormMessage state={state} />}

      {plan && !plan.fatal && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Rows read" value={plan.summary.rows} note={`Header on sheet row ${plan.headerRow}`} />
            <Stat label="Add or update" value={plan.summary.imported} note={`${plan.summary.unchanged} already in the catalog`} />
            <Stat label="Need review" value={plan.summary.needsReview} note="Imported, with warnings" />
            <Stat label="Rejected" value={plan.summary.rejected} note="Not imported" />
          </div>

          <Card title="What it will write">
            <ul className="grid gap-1 text-sm sm:grid-cols-2">
              <li>New conferences: {plan.summary.conferencesCreated}</li>
              <li>Existing conferences changed: {plan.summary.conferencesUpdated}</li>
              <li>New editions: {plan.summary.editionsCreated}</li>
              <li>Existing editions filled in: {plan.summary.editionsUpdated}</li>
              <li>Deadlines: {plan.summary.deadlinesCreated}</li>
              <li>Source links: {plan.summary.sourcesCreated}</li>
              <li>Planning records: {plan.summary.planningRecordsCreated}</li>
              <li>Database writes in total: {plan.writes}</li>
            </ul>
            <p className="mt-3 text-xs text-muted">
              New editions are marked Needs Verification, and imported deadlines and sources Unverified, until someone checks them against the official site.
            </p>
          </Card>

          <Card title="Column mapping">
            <Table head={["Sheet column", "Goes to", "Field"]}>
              {plan.columns
                .filter((c) => c.header.trim() !== "")
                .map((c) => (
                  <tr key={c.index}>
                    <Td>{c.header}</Td>
                    <Td>{c.field ? TARGET_LABELS[fieldTarget(c.field)] : <Badge tone="amber">Notes</Badge>}</Td>
                    <Td className="text-muted">
                      {c.field
                        ? fieldLabel(c.field, deadlineLabels)
                        : c.duplicateOf != null
                          ? `Same field as "${plan.columns[c.duplicateOf].header}"; values kept in notes`
                          : "Not recognised; values kept in notes"}
                    </Td>
                  </tr>
                ))}
            </Table>
          </Card>

          <Card
            title="Row log"
            aside={
              <div className="flex flex-wrap items-center gap-2">
                {(["all", "review", "rejected"] as const).map((f) => (
                  <Button key={f} type="button" size="sm" variant={filter === f ? "primary" : "secondary"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                    {f === "all" ? "All" : f === "review" ? "Needs review" : "Rejected"}
                  </Button>
                ))}
                <Button type="button" size="sm" onClick={() => downloadLog(plan, source)}>
                  Download CSV
                </Button>
              </div>
            }
          >
            {rows.length === 0 ? (
              <p className="text-sm text-muted">No rows in this view.</p>
            ) : (
              <Table head={["Row", "Conference", "Year", "Result", "Details"]}>
                {rows.map((r) => (
                  <tr key={r.rowNumber}>
                    <Td className="text-muted">{r.rowNumber}</Td>
                    <Td>{r.name ?? <span className="text-muted">(no name)</span>}</Td>
                    <Td>{r.year ?? "—"}</Td>
                    <Td>
                      <Badge tone={OUTCOME[r.outcome].tone}>{OUTCOME[r.outcome].label}</Badge>
                    </Td>
                    <Td>
                      {r.changes.length > 0 && <p className="text-xs text-muted">{r.changes.join(", ")}</p>}
                      <ul className="mt-1 space-y-0.5 text-xs">
                        {r.issues.map((i, n) => (
                          <li key={n} className={i.level === "error" ? "text-red-700" : i.level === "warning" ? "text-amber-800" : "text-muted"}>
                            {i.message}
                          </li>
                        ))}
                      </ul>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          {state?.mode === "preview" && previewed && (
            <Card title="Step 2: Import" className="border-gold-dark/50">
              {plan.writes === 0 ? (
                <Notice>Everything in this file is already in the catalog. There is nothing to import.</Notice>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="gold" disabled={pending} onClick={runImport}>
                    {pending ? "Importing…" : `Import ${plan.summary.imported} rows`}
                  </Button>
                  <span className="text-xs text-muted">
                    Uploads {previewed.file.name} again and re-checks it against the catalog first. Rejected rows are skipped. Safe to run again: existing records only get their empty fields filled.
                  </span>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
