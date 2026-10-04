import { PageHeader } from "@/components/shell/page-header";
import { Badge, PlanningStatusBadge } from "@/components/ui/badge";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PendingSave } from "@/components/ui/pending-save";
import { Table, Td } from "@/components/ui/table";
import { listEditionOptions, listFollowUps, listPlanningRecords } from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/domain";

// Representative outcome fields from SDS 4.10; the final set and success
// metrics are sponsor-defined (SCRUM-70).
const OUTCOME_FIELDS = [
  "CCSE attendees",
  "Contacts made",
  "Companies / organizations engaged",
  "Partnership opportunities",
  "Sponsored-research leads",
  "Student opportunities",
  "Speaking invitations",
  "Trends / technology insights",
  "Recommended follow-up",
  "Overall assessment",
];

export default async function OutcomesPage() {
  const [editionOptions, followUps, planning] = await Promise.all([
    listEditionOptions(),
    listFollowUps(),
    listPlanningRecords(),
  ]);
  const history = planning.filter((p) => p.status === "Attended");

  return (
    <>
      <PageHeader
        title="Outcomes & History"
        description="Record what happened after attending, track follow-ups, and use history when evaluating the next edition."
      />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Conference Outcome Report" aside={<span className="text-xs text-muted">After attendance</span>}>
          <form className="grid gap-3 sm:grid-cols-2">
            <Field label="Conference / edition">
              <Select name="edition" options={editionOptions.map((e) => e.label)} />
            </Field>
            <Field label="Center represented">
              <Select name="center" options={["CAC", "CDSA", "Both"]} />
            </Field>
            {OUTCOME_FIELDS.map((f) => (
              <Field key={f} label={f}>
                <Textarea name={f} rows={2} />
              </Field>
            ))}
            <Field label="Recommend attending again?">
              <Select name="again" options={["Not Recorded", "Yes", "No", "Needs Discussion"]} />
            </Field>
            <div className="flex items-end sm:col-span-2">
              <PendingSave label="Save Outcome Report" />
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card title="Follow-Up Actions" aside={<span className="text-xs text-muted">Lightweight tracking</span>}>
            {followUps.length === 0 ? (
              <p className="text-sm text-muted">No follow-up actions yet.</p>
            ) : (
              <ul className="space-y-3">
                {followUps.map((f) => (
                  <li key={f.id} className="rounded-lg border border-line p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{f.action}</span>
                      <Badge tone={f.status === "Complete" ? "green" : f.status === "In Progress" ? "blue" : "amber"}>
                        {f.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted">
                      {f.conferenceName} {f.editionYear} · {f.owner} · due {formatDate(f.dueDate)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-4 space-y-3 border-t border-line pt-4">
              <Field label="Action">
                <Input name="action" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Owner">
                  <Input name="owner" />
                </Field>
                <Field label="Due date">
                  <Input name="due" type="date" />
                </Field>
              </div>
              <PendingSave label="Add Follow-Up" />
            </form>
          </Card>

          <Card title="Historical Intelligence">
            {history.length === 0 ? (
              <p className="text-sm text-muted">No attended editions yet.</p>
            ) : (
              <Table head={["Edition", "Center", "Status", "Cost"]}>
                {history.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      {p.conferenceName} {p.editionYear}
                    </Td>
                    <Td>{p.center}</Td>
                    <Td>
                      <PlanningStatusBadge status={p.status} />
                    </Td>
                    <Td>
                      {formatMoney(
                        [p.registration, p.travel, p.lodging, p.other].reduce<number>((s, v) => s + (v ?? 0), 0),
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
            <div className="mt-4">
              <Notice>Prior cost, attendance and outcomes stay visible when evaluating whether to attend again.</Notice>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
