import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { SectionNav, type Section } from "@/components/shell/section-nav";
import { Badge, PlanningStatusBadge, ReimbursementBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { saveEvaluation, saveFundingSource, savePlanningRecord } from "@/lib/actions/planning";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { budgetSummary } from "@/lib/budget";
import { compareCosts, type Requirements } from "@/lib/costs";
import {
  listCenters,
  listCostOptions,
  listEditionOptions,
  listEvaluationCriteria,
  listFundingSources,
  listPlanningRecords,
  listPlanningStatuses,
  listThemes,
} from "@/lib/data";
import {
  ELIGIBILITY_LABELS,
  formatDate,
  formatMoney,
  FUNDING_KIND_LABELS,
  INDEXING_LABELS,
  options,
  QUALITY_TIER_LABELS,
  RATING_LABELS,
  RATINGS,
  REIMBURSEMENT_LABELS,
  todayIso,
  type Eligibility,
  type IndexingService,
  type QualityTier,
} from "@/lib/domain";
import { spend } from "@/lib/metrics";

export const metadata: Metadata = { title: "Evaluate & plan" };

const money = (min = 0) => ({ type: "number", min, step: "0.01", inputMode: "decimal" as const, placeholder: "0.00" });

function param(v: string | string[] | undefined) {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() || undefined;
}

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  await connection(); // the cost comparison only looks at editions from today on
  const user = await requireUser();
  const params = await searchParams;
  const canEdit = can(user.role, "planning:edit");
  const canFund = can(user.role, "funding:manage");
  const canEvaluate = can(user.role, "evaluation:edit");
  const [records, editions, centers, statuses, criteria, funding, costOptions, themes] = await Promise.all([
    listPlanningRecords(),
    listEditionOptions(),
    listCenters(),
    listPlanningStatuses(),
    listEvaluationCriteria(),
    listFundingSources(),
    listCostOptions(),
    listThemes(),
  ]);
  const requirements: Requirements = {
    theme: param(params.theme),
    minTier: param(params.tier) as QualityTier | undefined,
    indexing: param(params.indexing) as IndexingService | undefined,
    verifiedIndexingOnly: param(params.verified) === "1",
    eligibility: param(params.eligibility) as Eligibility | undefined,
    from: todayIso(),
  };
  const comparing = !!(requirements.theme || requirements.minTier || requirements.indexing || requirements.eligibility || requirements.verifiedIndexingOnly);
  const comparison = compareCosts(costOptions, requirements);
  // CAC and CDSA get side-by-side assessments; CCSE is broader interest.
  const evalCenters = centers.filter((c) => c.code !== "CCSE");
  const noEditions = editions.length === 0;
  // "Edit" on a row opens the form with that record's saved values, so
  // recording actuals later doesn't blank the estimate.
  const editing = canEdit ? records.find((r) => r.id === param(params.edit)) : undefined;
  // A retired status stays selectable for the record that still uses it, so
  // saving an edit doesn't quietly switch it to the first active status.
  const statusOptions = statuses.map((s) => ({ value: s.code, label: s.label }));
  if (editing?.statusCode && !statuses.some((s) => s.code === editing.statusCode)) {
    statusOptions.push({ value: editing.statusCode, label: editing.status });
  }
  const summary = budgetSummary(records);
  const budgetTotal = records
    .filter((r) => r.statusCode !== "not_attending")
    .reduce((sum, r) => sum + spend({ actualUsd: r.actualUsd, estimatedUsd: r.totalUsd }), 0);
  const sections: Section[] = [
    { id: "records", label: "Planning records" },
    ...(summary.rows.length > 0 ? [{ id: "budget-summary", label: "Budget by center" }] : []),
    ...(canEdit && !noEditions ? [{ id: "budget", label: "Add estimate" }] : []),
    { id: "compare", label: "Lowest cost" },
    { id: "funding", label: "Funding" },
    { id: "evaluate", label: canEvaluate && !noEditions ? "Rate an edition" : "Criteria" },
  ];

  return (
    <>
      <PageHeader
        title="Evaluate & plan"
        description="Rate each edition for CAC and CDSA, track where it stands, and estimate what attending will cost."
      />
      <SectionNav sections={sections} />

      {noEditions && (
        <div className="mb-4">
          <Notice>
            Planning works on conference editions.{" "}
            <Link href="/catalog" className="font-medium underline">
              Add an edition in the catalog
            </Link>{" "}
            first.
          </Notice>
        </div>
      )}

      <section aria-labelledby="workflow" className="mb-4 rounded-xl border border-line bg-white px-5 py-4 shadow-sm">
        <h2 id="workflow" className="text-sm font-semibold text-ink">
          Planning stages
        </h2>
        <ol className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {statuses
            .filter((s) => s.code !== "not_attending")
            .map((s, i, arr) => (
              <li key={s.code} className="flex items-center gap-2">
                <PlanningStatusBadge code={s.code} label={s.label} />
                {i < arr.length - 1 && <Icon name="chevronRight" className="h-4 w-4 text-zinc-300" />}
              </li>
            ))}
        </ol>
        <p className="mt-2 text-xs text-muted">
          &ldquo;Not Attending&rdquo; can be set at any stage. Final terminology needs sponsor approval.
        </p>
      </section>

      <div className="space-y-4">
        <Card
          id="records"
          title="Planning records"
          description="One row per edition and center."
          aside={
            records.length > 0 && (
              <span className="text-right text-sm text-muted">
                Total <span className="font-semibold text-ink">{formatMoney(budgetTotal)}</span>
                <span className="block text-xs">USD; actuals where recorded; excludes &ldquo;Not Attending&rdquo;</span>
              </span>
            )
          }
        >
          {records.length === 0 ? (
            <EmptyState icon="plan" title="No planning records yet">
              {canEdit && !noEditions ? "Add a budget estimate below to start planning an edition." : "Planning records will appear here."}
            </EmptyState>
          ) : (
            <Table head={["Edition", "Center", "Status", "Costs", "Less funding", "Net estimate", "Actual", "Reimbursement"]} minWidth={1000} stack>
              {records.map((r) => {
                const parts = (
                  [
                    ["Registration", r.registration],
                    ["Travel", r.travel],
                    ["Lodging", r.lodging],
                    ["Visa", r.visa],
                    ["Local transport", r.localTransport],
                    ["Publication", r.publication],
                    ["Other", r.other],
                  ] as const
                ).filter(([, v]) => v != null && v > 0);
                const foreign = r.currency !== "USD";
                const amount = (v: number | null) => (foreign && v != null ? `${v.toLocaleString("en-US")} ${r.currency}` : formatMoney(v));
                return (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/catalog/${r.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                        {r.edition}
                      </Link>
                      <span className="block text-xs text-muted">
                        {[r.period, r.attendees != null && `${r.attendees} attending`].filter(Boolean).join(" · ")}
                      </span>
                      {canEdit && (
                        <Link href={`/plan?edit=${r.id}#budget`} className="text-xs font-medium text-blue-700 hover:underline">
                          Edit
                        </Link>
                      )}
                    </Td>
                    <Td>{r.center}</Td>
                    <Td>
                      <PlanningStatusBadge code={r.statusCode} label={r.status} />
                    </Td>
                    <Td className="text-xs">
                      <span className="font-medium tabular-nums">{amount(r.gross)}</span>
                      {parts.length > 0 && (
                        <span className="block max-w-56 text-muted">
                          {parts.map(([label, v]) => `${label} ${amount(v)}`).join(" · ")}
                        </span>
                      )}
                    </Td>
                    <Td className="text-xs tabular-nums">
                      {(r.discount ?? 0) + (r.funding ?? 0) > 0 ? amount((r.discount ?? 0) + (r.funding ?? 0)) : "—"}
                      {r.fundingSource && <span className="block text-muted">{r.fundingSource}</span>}
                    </Td>
                    <Td className="font-semibold tabular-nums">
                      {amount(r.total)}
                      {foreign && <span className="block text-xs font-normal text-muted">{formatMoney(r.totalUsd)}</span>}
                    </Td>
                    <Td className="tabular-nums">
                      {r.actual != null ? amount(r.actual) : "—"}
                      {r.actual != null && r.total != null && r.total > 0 && (
                        <span className={`block text-xs ${r.actual > r.total ? "text-red-700" : "text-emerald-700"}`}>
                          {r.actual > r.total ? "+" : "−"}
                          {amount(Math.abs(r.actual - r.total))} vs estimate
                        </span>
                      )}
                    </Td>
                    <Td>
                      <ReimbursementBadge status={r.reimbursement} />
                    </Td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Card>

        {summary.rows.length > 0 && (
          <Card
            id="budget-summary"
            title="Budget by center and period"
            description="USD. Expected uses the actual cost once a trip is recorded, otherwise the estimate. Excludes “Not Attending”. Records without a budget period count under their edition's year."
          >
            <Table head={["Period", "Center", "Records", "Attendees", "Estimated", "Actual so far", "Expected"]} minWidth={720}>
              {summary.rows.map((row) => (
                <tr key={`${row.center}-${row.period}`}>
                  <Td>{row.period}</Td>
                  <Td>{row.center}</Td>
                  <Td className="tabular-nums">{row.records}</Td>
                  <Td className="tabular-nums">{row.attendees}</Td>
                  <Td className="tabular-nums">{formatMoney(row.estimatedUsd)}</Td>
                  <Td className="tabular-nums">{row.actualUsd > 0 ? formatMoney(row.actualUsd) : "—"}</Td>
                  <Td className="font-semibold tabular-nums">{formatMoney(row.expectedUsd)}</Td>
                </tr>
              ))}
              {summary.byCenter.map((row) => (
                <tr key={`center-${row.center}`} className="bg-zinc-50">
                  <Td>All periods</Td>
                  <Td className="font-medium">{row.center}</Td>
                  <Td className="tabular-nums">{row.records}</Td>
                  <Td className="tabular-nums">{row.attendees}</Td>
                  <Td className="tabular-nums">{formatMoney(row.estimatedUsd)}</Td>
                  <Td className="tabular-nums">{row.actualUsd > 0 ? formatMoney(row.actualUsd) : "—"}</Td>
                  <Td className="font-semibold tabular-nums">{formatMoney(row.expectedUsd)}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        )}

        {canEdit && !noEditions && (
          <Disclosure
            id="budget"
            icon="dollar"
            title={editing ? `Update ${editing.edition} (${editing.center})` : "Add or update a budget estimate"}
            description={
              editing
                ? "Saved values are filled in. Change what's new and save."
                : "Pick an edition and center. Saving again for the same pair replaces it, so use Edit on a row to change one."
            }
            defaultOpen={records.length === 0 || !!editing}
          >
            <ActionForm key={editing?.id ?? "new"} action={savePlanningRecord} submitLabel="Save planning record" className="grid gap-y-5">
              <FormSection title="What and who">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Edition" required>
                    <Select name="edition_id" required defaultValue={editing?.editionId} options={editions} />
                  </Field>
                  <Field label="Center" required>
                    <Select
                      name="center_id"
                      required
                      defaultValue={editing?.centerId}
                      options={centers.map((c) => ({ value: c.id, label: c.code }))}
                    />
                  </Field>
                  <Field label="Planning status" required>
                    <Select
                      name="status_code"
                      required
                      defaultValue={editing?.statusCode}
                      options={statusOptions}
                    />
                  </Field>
                  <Field label="Expected attendees">
                    <Input name="attendees" type="number" min={0} step={1} inputMode="numeric" defaultValue={editing?.attendees ?? undefined} />
                  </Field>
                </div>
              </FormSection>
              <FormSection
                title="Estimated costs"
                description="Total = registration + travel + accommodation + visa + local transport + publication charges + other, minus discounts and funding. Leave unknown amounts blank."
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Registration">
                    <Input name="registration" {...money()} defaultValue={editing?.registration ?? undefined} />
                  </Field>
                  <Field label="Airfare / mileage">
                    <Input name="travel" {...money()} defaultValue={editing?.travel ?? undefined} />
                  </Field>
                  <Field label="Accommodation">
                    <Input name="lodging" {...money()} defaultValue={editing?.lodging ?? undefined} />
                  </Field>
                  <Field label="Visa">
                    <Input name="visa" {...money()} defaultValue={editing?.visa ?? undefined} />
                  </Field>
                  <Field label="Local transport">
                    <Input name="local_transport" {...money()} defaultValue={editing?.localTransport ?? undefined} />
                  </Field>
                  <Field label="Publication charges">
                    <Input name="publication" {...money()} defaultValue={editing?.publication ?? undefined} />
                  </Field>
                  <Field label="Other">
                    <Input name="other" {...money()} defaultValue={editing?.other ?? undefined} />
                  </Field>
                  <Field label="Currency" hint="Three letters, e.g. USD, EUR.">
                    <Input name="currency" defaultValue={editing?.currency ?? "USD"} maxLength={3} />
                  </Field>
                  <Field label="Exchange rate to USD" hint="1 EUR = ? USD. Ignored for USD.">
                    <Input name="exchange_rate" type="number" min={0} step="0.0001" defaultValue={editing?.exchangeRate ?? 1} />
                  </Field>
                </div>
              </FormSection>
              <FormSection title="Funding and discounts">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Discount">
                    <Input name="discount" {...money()} defaultValue={editing?.discount ?? undefined} />
                  </Field>
                  <Field label="Discount note" hint="Student, early bird, group…">
                    <Input name="discount_note" defaultValue={editing?.discountNote ?? undefined} />
                  </Field>
                  <Field label="Funding amount">
                    <Input name="funding_amount" {...money()} defaultValue={editing?.funding ?? undefined} />
                  </Field>
                  <Field label="Funding source">
                    <Select
                      name="funding_source_id"
                      defaultValue={editing?.fundingSourceId ?? undefined}
                      placeholder={funding.length ? "None" : "No sources yet"}
                      options={funding.filter((f) => f.is_active).map((f) => ({ value: f.id, label: f.name }))}
                    />
                  </Field>
                  <Field label="Funding note" hint="Free text, if no source fits.">
                    <Input name="funding" defaultValue={editing?.fundingNote ?? undefined} />
                  </Field>
                  <Field label="Budget period" hint="For example FY2027 or AY2026-27.">
                    <Input name="period" defaultValue={editing?.period ?? undefined} />
                  </Field>
                </div>
              </FormSection>
              <FormSection title="After the trip" description="Record what was actually spent and where reimbursement stands.">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Actual total">
                    <Input name="actual_total" {...money()} defaultValue={editing?.actual ?? undefined} />
                  </Field>
                  <Field label="Reimbursement">
                    <Select name="reimbursement_status" defaultValue={editing?.reimbursement ?? "not_started"} options={options(REIMBURSEMENT_LABELS)} />
                  </Field>
                </div>
              </FormSection>
            </ActionForm>
            <p className="mt-3 text-xs text-muted">
              Budget figures are planning estimates, not accounting, procurement or reimbursement.
            </p>
          </Disclosure>
        )}

        <Card
          id="compare"
          title="Lowest-cost option that meets the requirements"
          description="Upcoming editions that satisfy the academic requirements, cheapest first. Blacklisted conferences are excluded."
        >
          <form action="/plan#compare" className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Research area">
              <Select name="theme" defaultValue={requirements.theme ?? ""} placeholder="Any" options={themes.map((t) => ({ value: t.id, label: t.name }))} />
            </Field>
            <Field label="Quality tier (at least)">
              <Select name="tier" defaultValue={requirements.minTier ?? ""} placeholder="Any" options={options(QUALITY_TIER_LABELS)} />
            </Field>
            <Field label="Indexed in">
              <Select name="indexing" defaultValue={requirements.indexing ?? ""} placeholder="Any" options={options(INDEXING_LABELS)} />
            </Field>
            <Field label="Eligible">
              <Select name="eligibility" defaultValue={requirements.eligibility ?? ""} placeholder="Anyone" options={options(ELIGIBILITY_LABELS)} />
            </Field>
            <div className="pb-2">
              <Checkbox name="verified" value="1" defaultChecked={requirements.verifiedIndexingOnly} label="Verified indexing only" />
            </div>
            <Button type="submit" variant="primary">
              Compare
            </Button>
          </form>
          {comparison.priced.length === 0 && comparison.unpriced.length === 0 ? (
            <EmptyState icon="dollar" title="No upcoming edition meets these requirements" compact>
              Loosen a requirement, or add upcoming editions to the catalog.
            </EmptyState>
          ) : (
            <Table head={["Edition", "Starts", "Tier", "Indexing", "Best known cost"]} minWidth={760} stack>
              {comparison.priced.slice(0, comparing ? 15 : 8).map((o, i) => (
                <tr key={o.editionId}>
                  <Td>
                    <Link href={`/catalog/${o.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                      {o.label}
                    </Link>
                    {i === 0 && (
                      <span className="ml-2">
                        <Badge tone="green">Lowest cost</Badge>
                      </span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(o.startDate)}</Td>
                  <Td>{o.qualityTier ? QUALITY_TIER_LABELS[o.qualityTier] : "—"}</Td>
                  <Td className="text-xs">
                    {o.indexing.length ? o.indexing.map((x) => INDEXING_LABELS[x as IndexingService] ?? x).join(", ") : "—"}
                    {o.indexing.length > 0 && !o.indexingVerified && <span className="block text-amber-700">Not verified</span>}
                  </Td>
                  <Td className="tabular-nums">
                    {formatMoney(o.costUsd)}
                    <span className="block text-xs text-muted">
                      {o.costSource === "planning" ? "Planning estimate" : o.costSource === "edition" ? "Edition estimate" : "Lowest registration fee"}
                    </span>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
          {comparison.unpriced.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              {comparison.unpriced.length} more qualifying edition{comparison.unpriced.length === 1 ? " has" : "s have"} no cost
              recorded yet: {comparison.unpriced.slice(0, 5).map((o) => o.label).join(", ")}
              {comparison.unpriced.length > 5 && "…"}
            </p>
          )}
        </Card>

        <Card id="funding" title="Funding sources" description="College limits, department budgets, development funds and grants. Utilization shows on the metrics page.">
          {funding.length === 0 ? (
            <EmptyState icon="dollar" title="No funding sources yet" compact />
          ) : (
            <Table head={["Source", "Kind", "Center", "Period", "Limit"]}>
              {funding.map((f) => (
                <tr key={f.id}>
                  <Td>
                    {f.name}
                    {!f.is_active && (
                      <span className="ml-2">
                        <Badge>Inactive</Badge>
                      </span>
                    )}
                  </Td>
                  <Td>{FUNDING_KIND_LABELS[f.kind]}</Td>
                  <Td>{f.centers?.code ?? "CCSE"}</Td>
                  <Td>{f.period ?? "—"}</Td>
                  <Td className="tabular-nums">{formatMoney(f.limit_amount)}</Td>
                </tr>
              ))}
            </Table>
          )}
          {canFund && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-blue-700 hover:underline">Add a funding source</summary>
              <ActionForm action={saveFundingSource} submitLabel="Add source" className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Field label="Name" required>
                  <Input name="name" required />
                </Field>
                <Field label="Kind">
                  <Select name="kind" defaultValue="department" options={options(FUNDING_KIND_LABELS)} />
                </Field>
                <Field label="Center">
                  <Select name="center_id" placeholder="CCSE-wide" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                </Field>
                <Field label="Period">
                  <Input name="period" placeholder="FY2027" />
                </Field>
                <Field label="Limit (USD)">
                  <Input name="limit_amount" {...money()} />
                </Field>
              </ActionForm>
            </details>
          )}
        </Card>

        <Disclosure
          id="evaluate"
          icon="check"
          title={canEvaluate && !noEditions ? "Rate an edition" : "Selection criteria"}
          description="Side-by-side CAC and CDSA assessment against the selection criteria."
        >
          <div className="mb-4">
            <Notice>
              These are candidate criteria. Robin, the center directors and stakeholders set the final criteria and
              weights; the app won&apos;t compute a score until they do.
            </Notice>
          </div>
          {canEvaluate && !noEditions ? (
            <ActionForm action={saveEvaluation} submitLabel="Save evaluation" className="space-y-4">
              <Field label="Edition" required className="max-w-sm">
                <Select name="edition_id" required options={editions} />
              </Field>
              <EvaluationTable criteria={criteria} centers={evalCenters} />
              <div className="grid gap-4 sm:grid-cols-2">
                {evalCenters.map((c) => (
                  <Field key={c.id} label={`${c.code} assessment and rationale`}>
                    <Textarea name={`assessment:${c.id}`} rows={2} />
                  </Field>
                ))}
              </div>
            </ActionForm>
          ) : (
            <EvaluationTable criteria={criteria} centers={evalCenters} disabled />
          )}
        </Disclosure>
      </div>
    </>
  );
}

function EvaluationTable({
  criteria,
  centers,
  disabled = false,
}: {
  criteria: { id: string; name: string; center_id: string | null }[];
  centers: { id: string; code: string }[];
  disabled?: boolean;
}) {
  return (
    <Table head={["Criterion", ...centers.map((c) => `${c.code} assessment`)]}>
      {criteria.map((cr) => (
        <tr key={cr.id}>
          <Td>{cr.name}</Td>
          {centers.map((center) =>
            cr.center_id != null && cr.center_id !== center.id ? (
              <Td key={center.id} className="text-muted">
                Not used
              </Td>
            ) : (
              <Td key={center.id}>
                <select
                  aria-label={`${cr.name}, ${center.code}`}
                  name={`${center.id}:${cr.id}`}
                  disabled={disabled}
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm hover:border-zinc-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-600/15 focus:outline-none disabled:bg-zinc-50"
                >
                  {RATINGS.map((r) => (
                    <option key={r} value={r}>
                      {RATING_LABELS[r]}
                    </option>
                  ))}
                </select>
              </Td>
            ),
          )}
        </tr>
      ))}
    </Table>
  );
}
