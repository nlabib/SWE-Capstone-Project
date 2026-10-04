import { PageHeader } from "@/components/shell/page-header";
import { PlanningStatusBadge } from "@/components/ui/badge";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PendingSave } from "@/components/ui/pending-save";
import { Table, Td } from "@/components/ui/table";
import { listEditionOptions, listPlanningRecords } from "@/lib/data";
import { CENTERS, formatMoney, PLANNING_STATUSES } from "@/lib/domain";

// Candidate criteria from SDS 4.6. Final criteria and weights come from the
// sponsor (SCRUM-67), so there is no computed score.
const CRITERIA = [
  "Mission alignment",
  "Relevant research themes",
  "Industry / networking potential",
  "Sponsored-research / partnership potential",
  "Student opportunity potential",
  "Estimated cost / accessibility",
  "Prior CCSE outcomes",
];
const RATINGS = ["Not Rated", "Low", "Medium", "High"] as const;

export default async function PlanPage() {
  const [records, editionOptions] = await Promise.all([listPlanningRecords(), listEditionOptions()]);
  const total = (r: (typeof records)[number]) => {
    const parts = [r.registration, r.travel, r.lodging, r.other];
    return parts.every((v) => v == null) ? null : parts.reduce<number>((s, v) => s + (v ?? 0), 0);
  };

  return (
    <>
      <PageHeader
        title="Evaluate & Plan"
        description="Center-specific evaluation, planning status and budget estimates for each edition."
      />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Conference Selection Framework" aside={<span className="text-xs text-muted">Sponsor-defined criteria</span>}>
          <div className="mb-4">
            <Notice>
              These are candidate criteria. Robin, the center directors and stakeholders set the final criteria and
              weights; the app won&apos;t compute a score until they do.
            </Notice>
          </div>
          <form>
            <div className="mb-4 max-w-sm">
              <Field label="Edition">
                <Select name="edition" options={editionOptions.map((e) => e.label)} />
              </Field>
            </div>
            <Table head={["Criterion", "CAC assessment", "CDSA assessment"]}>
              {CRITERIA.map((c) => (
                <tr key={c}>
                  <Td>{c}</Td>
                  {CENTERS.map((center) => (
                    <Td key={center}>
                      <select
                        aria-label={`${c}, ${center}`}
                        name={`${center}:${c}`}
                        className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm"
                      >
                        {RATINGS.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </Td>
                  ))}
                </tr>
              ))}
            </Table>
            <div className="mt-4">
              <PendingSave label="Save Evaluation" />
            </div>
          </form>
        </Card>

        <Card title="Planning Workflow" aside={<span className="text-xs text-muted">Representative terms</span>}>
          <ol className="flex flex-wrap items-center gap-2 text-sm">
            {PLANNING_STATUSES.filter((s) => s !== "Not Attending").map((s, i, arr) => (
              <li key={s} className="flex items-center gap-2">
                <PlanningStatusBadge status={s} />
                {i < arr.length - 1 && <span aria-hidden>→</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted">
            &ldquo;Not Attending&rdquo; is also supported. Final terminology needs sponsor approval.
          </p>
        </Card>

        <Card title="Planning Records" className="xl:col-span-2">
          <Table head={["Edition", "Center", "Status", "Registration", "Travel", "Lodging", "Other", "Est. total", "Attendees"]}>
            {records.map((r) => (
              <tr key={r.id}>
                <Td>
                  {r.conferenceName} {r.editionYear}
                </Td>
                <Td>{r.center}</Td>
                <Td>
                  <PlanningStatusBadge status={r.status} />
                </Td>
                <Td>{formatMoney(r.registration)}</Td>
                <Td>{formatMoney(r.travel)}</Td>
                <Td>{formatMoney(r.lodging)}</Td>
                <Td>{formatMoney(r.other)}</Td>
                <Td className="font-semibold">{formatMoney(total(r))}</Td>
                <Td>{r.expectedAttendees ?? "—"}</Td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Budget Estimate" className="xl:col-span-2">
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Edition">
              <Select name="edition" options={editionOptions.map((e) => e.label)} />
            </Field>
            <Field label="Center">
              <Select name="center" options={CENTERS} />
            </Field>
            <Field label="Planning status">
              <Select name="status" options={PLANNING_STATUSES} />
            </Field>
            <Field label="Expected attendees">
              <Input name="attendees" type="number" min={0} />
            </Field>
            <Field label="Registration ($)">
              <Input name="registration" type="number" min={0} />
            </Field>
            <Field label="Airfare / mileage ($)">
              <Input name="travel" type="number" min={0} />
            </Field>
            <Field label="Lodging ($)">
              <Input name="lodging" type="number" min={0} />
            </Field>
            <Field label="Other ($)">
              <Input name="other" type="number" min={0} />
            </Field>
            <Field label="Funding source">
              <Input name="funding" />
            </Field>
            <Field label="Period">
              <Select name="period" options={["Fiscal Year", "Academic Year", "Sponsor-selected period"]} />
            </Field>
            <div className="flex items-end sm:col-span-2">
              <PendingSave label="Save Planning Record" />
            </div>
          </form>
          <p className="mt-3 text-xs text-muted">
            Budget figures are planning estimates, not accounting, procurement or reimbursement.
          </p>
        </Card>
      </div>
    </>
  );
}
