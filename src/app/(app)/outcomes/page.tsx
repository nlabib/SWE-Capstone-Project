import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { FollowUpBadge, PlanningStatusBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { addFollowUp, saveOutcomeReport, setFollowUpStatus } from "@/lib/actions/outcomes";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listEditionOptions, listFollowUps, listOutcomeReports, listPlanningRecords } from "@/lib/data";
import { ATTEND_AGAIN_LABELS, FOLLOW_UP_LABELS, formatDate, formatMoney, options, OUTCOME_TEXT_FIELDS } from "@/lib/domain";

export default async function OutcomesPage() {
  const user = await requireUser();
  const canSubmit = can(user.role, "outcomes:submit");
  const canFollowUp = can(user.role, "followups:submit");
  const isAdmin = can(user.role, "admin:manage");
  const [editions, centers, reports, followUps, planning] = await Promise.all([
    listEditionOptions(),
    listCenters(),
    listOutcomeReports(),
    listFollowUps(),
    listPlanningRecords(),
  ]);
  const attended = planning.filter((p) => p.statusCode === "attended");

  return (
    <>
      <PageHeader
        title="Outcomes & History"
        description="Record what happened after attending, track follow-ups, and use history when evaluating the next edition."
      />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {canSubmit && (
            <Card title="Conference Outcome Report" aside={<span className="text-xs text-muted">After attendance</span>}>
              {editions.length === 0 ? (
                <p className="text-sm text-muted">Add a conference edition in the catalog first.</p>
              ) : (
                <ActionForm action={saveOutcomeReport} submitLabel="Save Outcome Report" className="grid gap-3 sm:grid-cols-2">
                  <Field label="Conference / edition">
                    <Select name="edition_id" required options={editions} />
                  </Field>
                  <Field label="Center represented">
                    <Select name="center_id" placeholder="CCSE / both" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="CCSE attendees" hint="Separate names with commas.">
                      <Input name="attendees" />
                    </Field>
                  </div>
                  {OUTCOME_TEXT_FIELDS.map(([name, label]) => (
                    <Field key={name} label={label}>
                      <Textarea name={name} rows={2} />
                    </Field>
                  ))}
                  <Field label="Responsible person">
                    <Input name="responsible_person" />
                  </Field>
                  <Field label="Follow-up due date">
                    <Input name="follow_up_due_date" type="date" />
                  </Field>
                  <Field label="Recommend attending again?">
                    <Select name="attend_again" placeholder="Not recorded" options={options(ATTEND_AGAIN_LABELS)} />
                  </Field>
                </ActionForm>
              )}
              <p className="mt-3 text-xs text-muted">Final fields and success measures are sponsor-defined.</p>
            </Card>
          )}

          <Card title="Outcome Reports">
            {reports.length === 0 ? (
              <p className="text-sm text-muted">No outcome reports yet.</p>
            ) : (
              <Table head={["Edition", "Center", "Attend again?", "Assessment"]}>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/catalog/${r.conferenceId}`} className="text-blue-700 hover:underline">
                        {r.edition}
                      </Link>
                    </Td>
                    <Td>{r.center ?? "CCSE"}</Td>
                    <Td>{r.attendAgain ? ATTEND_AGAIN_LABELS[r.attendAgain] : "—"}</Td>
                    <Td className="text-muted">{r.assessment ?? "—"}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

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
                      <FollowUpBadge status={f.status} />
                    </div>
                    <p className="mt-1 text-muted">
                      {f.edition} · {f.owner ?? "Unassigned"}
                      {f.dueDate && ` · due ${formatDate(f.dueDate)}`}
                    </p>
                    {canFollowUp && (isAdmin || f.relatedUserIds.includes(user.id)) && (
                      <form action={setFollowUpStatus.bind(null, f.id)} className="mt-2 flex items-center gap-2">
                        <select
                          name="status"
                          defaultValue={f.status}
                          aria-label="Status"
                          className="rounded-md border border-line bg-white px-2 py-1 text-xs"
                        >
                          {options(FOLLOW_UP_LABELS).map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="text-xs text-blue-700 hover:underline">
                          Update
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canFollowUp && reports.length > 0 && (
              <div className="mt-4 border-t border-line pt-4">
                <ActionForm action={addFollowUp} submitLabel="Add Follow-Up">
                  <Field label="Outcome report">
                    <Select
                      name="outcome_report_id"
                      required
                      options={reports.map((r) => ({ value: r.id, label: `${r.edition}${r.center ? ` (${r.center})` : ""}` }))}
                    />
                  </Field>
                  <Field label="Action *">
                    <Input name="action" required />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Owner">
                      <Input name="owner" />
                    </Field>
                    <Field label="Due date">
                      <Input name="due_date" type="date" />
                    </Field>
                  </div>
                  <Field label="Notes">
                    <Textarea name="notes" rows={2} />
                  </Field>
                </ActionForm>
              </div>
            )}
          </Card>

          <Card title="Historical Intelligence">
            {attended.length === 0 ? (
              <p className="text-sm text-muted">No attended editions yet.</p>
            ) : (
              <Table head={["Edition", "Center", "Status", "Cost"]}>
                {attended.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/catalog/${p.conferenceId}`} className="text-blue-700 hover:underline">
                        {p.edition}
                      </Link>
                    </Td>
                    <Td>{p.center}</Td>
                    <Td>
                      <PlanningStatusBadge code={p.statusCode} label={p.status} />
                    </Td>
                    <Td>{formatMoney(p.total)}</Td>
                  </tr>
                ))}
              </Table>
            )}
            <div className="mt-4">
              <Notice>Prior cost, attendance and outcomes stay visible on each conference when evaluating whether to attend again.</Notice>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
