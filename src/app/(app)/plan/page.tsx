import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { PlanningStatusBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { saveEvaluation, savePlanningRecord } from "@/lib/actions/planning";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listEditionOptions, listEvaluationCriteria, listPlanningRecords, listPlanningStatuses } from "@/lib/data";
import { formatMoney, RATING_LABELS, RATINGS } from "@/lib/domain";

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

  return (
    <>
      <PageHeader
        title="Evaluate & Plan"
        description="Center-specific evaluation, planning status and budget estimates for each edition."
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

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Conference Selection Framework" aside={<span className="text-xs text-muted">Sponsor-defined criteria</span>}>
          <div className="mb-4">
            <Notice>
              These are candidate criteria. Robin, the center directors and stakeholders set the final criteria and
              weights; the app won&apos;t compute a score until they do.
            </Notice>
          </div>
          {canEdit && !noEditions ? (
            <ActionForm action={saveEvaluation} submitLabel="Save Evaluation" className="space-y-4">
              <div className="max-w-sm">
                <Field label="Edition">
                  <Select name="edition_id" required options={editions} />
                </Field>
              </div>
              <EvaluationTable criteria={criteria} centers={evalCenters} />
              <div className="grid gap-3 sm:grid-cols-2">
                {evalCenters.map((c) => (
                  <Field key={c.id} label={`${c.code} assessment / rationale`}>
                    <Textarea name={`assessment:${c.id}`} rows={2} />
                  </Field>
                ))}
              </div>
            </ActionForm>
          ) : (
            <EvaluationTable criteria={criteria} centers={evalCenters} disabled />
          )}
        </Card>

        <Card title="Planning Workflow" aside={<span className="text-xs text-muted">Representative terms</span>}>
          <ol className="flex flex-wrap items-center gap-2 text-sm">
            {statuses
              .filter((s) => s.code !== "not_attending")
              .map((s, i, arr) => (
                <li key={s.code} className="flex items-center gap-2">
                  <PlanningStatusBadge code={s.code} label={s.label} />
                  {i < arr.length - 1 && <span aria-hidden>→</span>}
                </li>
              ))}
          </ol>
          <p className="mt-3 text-xs text-muted">
            &ldquo;Not Attending&rdquo; is also supported. Final terminology needs sponsor approval.
          </p>
        </Card>

        <Card title="Planning Records" className="xl:col-span-2">
          {records.length === 0 ? (
            <p className="text-sm text-muted">No planning records yet.</p>
          ) : (
            <Table head={["Edition", "Center", "Status", "Registration", "Travel", "Lodging", "Other", "Est. total", "Attendees", "Period"]}>
              {records.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/catalog/${r.conferenceId}`} className="text-blue-700 hover:underline">
                      {r.edition}
                    </Link>
                  </Td>
                  <Td>{r.center}</Td>
                  <Td>
                    <PlanningStatusBadge code={r.statusCode} label={r.status} />
                  </Td>
                  <Td>{formatMoney(r.registration)}</Td>
                  <Td>{formatMoney(r.travel)}</Td>
                  <Td>{formatMoney(r.lodging)}</Td>
                  <Td>{formatMoney(r.other)}</Td>
                  <Td className="font-semibold">{formatMoney(r.total)}</Td>
                  <Td>{r.attendees ?? "—"}</Td>
                  <Td>{r.period ?? "—"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        {canEdit && !noEditions && (
          <Card title="Budget Estimate" className="xl:col-span-2">
            <p className="mb-3 text-sm text-muted">One record per edition and center. Saving again updates it.</p>
            <ActionForm action={savePlanningRecord} submitLabel="Save Planning Record" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Edition">
                <Select name="edition_id" required options={editions} />
              </Field>
              <Field label="Center">
                <Select name="center_id" required options={centers.map((c) => ({ value: c.id, label: c.code }))} />
              </Field>
              <Field label="Planning status">
                <Select name="status_code" required options={statuses.map((s) => ({ value: s.code, label: s.label }))} />
              </Field>
              <Field label="Expected attendees">
                <Input name="attendees" type="number" min={0} step={1} />
              </Field>
              <Field label="Registration ($)">
                <Input name="registration" type="number" min={0} step="0.01" />
              </Field>
              <Field label="Airfare / mileage ($)">
                <Input name="travel" type="number" min={0} step="0.01" />
              </Field>
              <Field label="Lodging ($)">
                <Input name="lodging" type="number" min={0} step="0.01" />
              </Field>
              <Field label="Other ($)">
                <Input name="other" type="number" min={0} step="0.01" />
              </Field>
              <Field label="Funding source">
                <Input name="funding" />
              </Field>
              <Field label="Budget period" hint="For example FY2027 or AY2026-27.">
                <Input name="period" />
              </Field>
            </ActionForm>
            <p className="mt-3 text-xs text-muted">
              Budget figures are planning estimates, not accounting, procurement or reimbursement.
            </p>
          </Card>
        )}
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
                  className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm disabled:bg-zinc-50"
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
