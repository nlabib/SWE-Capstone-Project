import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { PlanningStatusBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { saveEvaluation, savePlanningRecord } from "@/lib/actions/planning";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listEditionOptions, listEvaluationCriteria, listPlanningRecords, listPlanningStatuses } from "@/lib/data";
import { formatMoney, RATING_LABELS, RATINGS } from "@/lib/domain";

export const metadata: Metadata = { title: "Evaluate & plan" };

export default async function PlanPage() {
  const user = await requireUser();
  const canEdit = can(user.role, "planning:edit");
  const [records, editions, centers, statuses, criteria] = await Promise.all([
    listPlanningRecords(),
    listEditionOptions(),
    listCenters(),
    listPlanningStatuses(),
    listEvaluationCriteria(),
  ]);
  // CAC and CDSA get side-by-side assessments; CCSE is broader interest.
  const evalCenters = centers.filter((c) => c.code !== "CCSE");
  const noEditions = editions.length === 0;
  const budgetTotal = records
    .filter((r) => r.statusCode !== "not_attending")
    .reduce((sum, r) => sum + (r.total ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Evaluate & plan"
        description="Rate each edition for CAC and CDSA, track where it stands, and estimate what attending will cost."
      />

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
          title="Planning records"
          description="One row per edition and center."
          aside={
            records.length > 0 && (
              <span className="text-right text-sm text-muted">
                Estimated total <span className="font-semibold text-ink">{formatMoney(budgetTotal)}</span>
                <span className="block text-xs">Excludes &ldquo;Not Attending&rdquo;</span>
              </span>
            )
          }
        >
          {records.length === 0 ? (
            <EmptyState icon="plan" title="No planning records yet">
              {canEdit && !noEditions ? "Add a budget estimate below to start planning an edition." : "Planning records will appear here."}
            </EmptyState>
          ) : (
            <Table
              head={["Edition", "Center", "Status", "Registration", "Travel", "Lodging", "Other", "Est. total", "Attendees", "Period"]}
              minWidth={960}
            >
              {records.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/catalog/${r.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                      {r.edition}
                    </Link>
                  </Td>
                  <Td>{r.center}</Td>
                  <Td>
                    <PlanningStatusBadge code={r.statusCode} label={r.status} />
                  </Td>
                  <Td className="tabular-nums">{formatMoney(r.registration)}</Td>
                  <Td className="tabular-nums">{formatMoney(r.travel)}</Td>
                  <Td className="tabular-nums">{formatMoney(r.lodging)}</Td>
                  <Td className="tabular-nums">{formatMoney(r.other)}</Td>
                  <Td className="font-semibold tabular-nums">{formatMoney(r.total)}</Td>
                  <Td>{r.attendees ?? "—"}</Td>
                  <Td>{r.period ?? "—"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        {canEdit && !noEditions && (
          <Disclosure
            id="budget"
            icon="dollar"
            title="Add or update a budget estimate"
            description="Pick an edition and center. Saving again for the same pair updates it."
            defaultOpen={records.length === 0}
          >
            <ActionForm action={savePlanningRecord} submitLabel="Save planning record" className="grid gap-y-5">
              <FormSection title="What and who">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Edition" required>
                    <Select name="edition_id" required options={editions} />
                  </Field>
                  <Field label="Center" required>
                    <Select name="center_id" required options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                  </Field>
                  <Field label="Planning status" required>
                    <Select name="status_code" required options={statuses.map((s) => ({ value: s.code, label: s.label }))} />
                  </Field>
                  <Field label="Expected attendees">
                    <Input name="attendees" type="number" min={0} step={1} inputMode="numeric" />
                  </Field>
                </div>
              </FormSection>
              <FormSection title="Estimated costs" description="Per edition and center, in US dollars. Leave unknown amounts blank.">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Registration">
                    <Input name="registration" type="number" min={0} step="0.01" inputMode="decimal" placeholder="$0.00" />
                  </Field>
                  <Field label="Airfare / mileage">
                    <Input name="travel" type="number" min={0} step="0.01" inputMode="decimal" placeholder="$0.00" />
                  </Field>
                  <Field label="Lodging">
                    <Input name="lodging" type="number" min={0} step="0.01" inputMode="decimal" placeholder="$0.00" />
                  </Field>
                  <Field label="Other">
                    <Input name="other" type="number" min={0} step="0.01" inputMode="decimal" placeholder="$0.00" />
                  </Field>
                  <Field label="Funding source">
                    <Input name="funding" />
                  </Field>
                  <Field label="Budget period" hint="For example FY2027 or AY2026-27.">
                    <Input name="period" />
                  </Field>
                </div>
              </FormSection>
            </ActionForm>
            <p className="mt-3 text-xs text-muted">
              Budget figures are planning estimates, not accounting, procurement or reimbursement.
            </p>
          </Disclosure>
        )}

        <Disclosure
          id="evaluate"
          icon="check"
          title={canEdit && !noEditions ? "Rate an edition" : "Selection criteria"}
          description="Side-by-side CAC and CDSA assessment against the selection criteria."
        >
          <div className="mb-4">
            <Notice>
              These are candidate criteria. Robin, the center directors and stakeholders set the final criteria and
              weights; the app won&apos;t compute a score until they do.
            </Notice>
          </div>
          {canEdit && !noEditions ? (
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
