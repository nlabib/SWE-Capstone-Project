import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { FollowUpBadge, PlanningStatusBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card, EmptyState } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/confirm-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { addFollowUp, saveOutcomeReport, setFollowUpStatus } from "@/lib/actions/outcomes";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listEditionOptions, listFollowUps, listOutcomeReports, listPlanningRecords } from "@/lib/data";
import { ATTEND_AGAIN_LABELS, FOLLOW_UP_LABELS, formatDate, formatMoney, options, OUTCOME_TEXT_FIELDS } from "@/lib/domain";

export const metadata: Metadata = { title: "Outcomes" };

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
  // The database lets admins and a report's author add follow-ups to it.
  const followUpReports = isAdmin ? reports : reports.filter((r) => r.submittedBy === user.id);

  return (
    <>
      <PageHeader
        title="Outcomes & history"
        description="Record what happened after attending, track follow-ups, and use that history when deciding on the next edition."
      />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-4">
          {canSubmit && (
            <Disclosure
              id="report"
              icon="file"
              title="Write an outcome report"
              description="After attending: who went, who you met, and whether it's worth going again."
            >
              {editions.length === 0 ? (
                <EmptyState icon="calendar" title="No editions yet" compact>
                  Add a conference edition in the catalog first.
                </EmptyState>
              ) : (
                <ActionForm action={saveOutcomeReport} submitLabel="Save outcome report" className="grid gap-y-5">
                  <FormSection title="Which conference">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Conference edition" required>
                        <Select name="edition_id" required options={editions} />
                      </Field>
                      <Field label="Center represented">
                        <Select name="center_id" placeholder="CCSE / both" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                      </Field>
                      <Field label="CCSE attendees" hint="Separate names with commas." className="sm:col-span-2">
                        <Input name="attendees" />
                      </Field>
                    </div>
                  </FormSection>
                  <FormSection title="What came of it" description="Final fields and success measures are sponsor-defined.">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {OUTCOME_TEXT_FIELDS.map(([name, label]) => (
                        <Field key={name} label={label}>
                          <Textarea name={name} rows={2} />
                        </Field>
                      ))}
                    </div>
                  </FormSection>
                  <FormSection title="Next steps">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="Responsible person">
                        <Input name="responsible_person" />
                      </Field>
                      <Field label="Follow-up due date">
                        <Input name="follow_up_due_date" type="date" />
                      </Field>
                      <Field label="Recommend attending again?">
                        <Select name="attend_again" placeholder="Not recorded" options={options(ATTEND_AGAIN_LABELS)} />
                      </Field>
                    </div>
                  </FormSection>
                </ActionForm>
              )}
            </Disclosure>
          )}

          <Card title="Outcome reports">
            {reports.length === 0 ? (
              <EmptyState icon="file" title="No outcome reports yet">
                {canSubmit ? "After a conference, write a report above so the next decision has history to go on." : "Reports appear here after a conference."}
              </EmptyState>
            ) : (
              <Table head={["Edition", "Center", "Attend again?", "Assessment"]}>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/catalog/${r.conferenceId}`} className="font-medium text-blue-700 hover:underline">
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

          <Card title="Past attendance" description="Prior cost, attendance and outcomes also show on each conference's page.">
            {attended.length === 0 ? (
              <EmptyState icon="history" title="No attended editions yet" compact />
            ) : (
              <Table head={["Edition", "Center", "Status", "Cost"]}>
                {attended.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/catalog/${p.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                        {p.edition}
                      </Link>
                    </Td>
                    <Td>{p.center}</Td>
                    <Td>
                      <PlanningStatusBadge code={p.statusCode} label={p.status} />
                    </Td>
                    <Td className="tabular-nums">{formatMoney(p.totalUsd)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card id="follow-ups" title="Follow-up actions" description="Things promised at a conference, and who owns them.">
            {followUps.length === 0 ? (
              <EmptyState icon="checkCircle" title="No follow-up actions yet" compact />
            ) : (
              <ul className="space-y-3">
                {followUps.map((f) => (
                  <li key={f.id} className="rounded-lg border border-line p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-ink">{f.action}</span>
                      <FollowUpBadge status={f.status} />
                    </div>
                    <p className="mt-1 text-muted">
                      {f.edition} · {f.owner ?? "Unassigned"}
                      {f.dueDate && ` · due ${formatDate(f.dueDate)}`}
                    </p>
                    {canFollowUp && (isAdmin || f.relatedUserIds.includes(user.id)) && (
                      <form action={setFollowUpStatus.bind(null, f.id)} className="mt-3 flex items-center gap-2">
                        <div className="w-40">
                          <Select
                            name="status"
                            defaultValue={f.status}
                            aria-label="Status"
                            controlSize="sm"
                            options={options(FOLLOW_UP_LABELS)}
                          />
                        </div>
                        <SubmitButton size="sm">Update</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canFollowUp && followUpReports.length > 0 && (
            <Disclosure title="Add a follow-up" description="Attach a next step to an outcome report.">
              <ActionForm action={addFollowUp} submitLabel="Add follow-up">
                <Field label="Outcome report" required>
                  <Select
                    name="outcome_report_id"
                    required
                    options={followUpReports.map((r) => ({ value: r.id, label: `${r.edition}${r.center ? ` (${r.center})` : ""}` }))}
                  />
                </Field>
                <Field label="Action" required>
                  <Input name="action" required placeholder="e.g. Email the sponsor contact we met" />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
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
            </Disclosure>
          )}
        </div>
      </div>
    </>
  );
}
