import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { addDeadline } from "@/lib/actions/deadlines";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listAlertConfigurations, listCenters, listDeadlines, listDeadlineTypes, listEditionOptions, listRecentAlerts } from "@/lib/data";
import { daysUntil, formatDate, options, VERIFICATION_LABELS } from "@/lib/domain";

function DaysLeft({ days }: { days: number }) {
  if (days < 0) return <Badge>Passed</Badge>;
  const tone = days <= 7 ? "red" : days <= 30 ? "amber" : "gray";
  return <Badge tone={tone}>{days === 0 ? "Today" : `${days} days`}</Badge>;
}

export default async function DeadlinesPage({ searchParams }: PageProps<"/deadlines">) {
  await connection(); // days remaining depend on today's date
  const user = await requireUser();
  const showPast = (await searchParams).past === "1";
  const [deadlines, editions, types, centers, alerts, recentAlerts] = await Promise.all([
    listDeadlines({ upcomingOnly: !showPast }),
    listEditionOptions(),
    listDeadlineTypes(),
    listCenters(),
    listAlertConfigurations(),
    listRecentAlerts(),
  ]);
  const deadlineAlerts = alerts.filter((a) => a.kind === "deadline");

  return (
    <>
      <PageHeader title="Deadlines & Alerts" description="Every deadline type for every edition, with in-app reminder windows." />

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card
          title="Edition Deadlines"
          aside={
            <Link href={showPast ? "/deadlines" : "/deadlines?past=1"} className="text-sm text-blue-700 hover:underline">
              {showPast ? "Upcoming only" : "Include past"}
            </Link>
          }
        >
          {deadlines.length === 0 ? (
            <p className="text-sm text-muted">No {showPast ? "" : "upcoming "}deadlines recorded.</p>
          ) : (
            <Table head={["Edition", "Deadline type", "Date", "Days left", "Center", "Verification"]}>
              {deadlines.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <Link href={`/catalog/${d.conferenceId}`} className="text-blue-700 hover:underline">
                      {d.edition}
                    </Link>
                  </Td>
                  <Td>{d.type}</Td>
                  <Td>{formatDate(d.dueDate)}</Td>
                  <Td>
                    <DaysLeft days={daysUntil(d.dueDate)} />
                  </Td>
                  <Td>{d.center ?? "All"}</Td>
                  <Td>
                    <VerificationBadge status={d.verification} />
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Recent Alerts" aside={<span className="text-xs text-muted">Daily scan</span>}>
            {recentAlerts.length === 0 ? (
              <p className="text-sm text-muted">No alerts yet. The daily scan raises one when a deadline enters a reminder window.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {recentAlerts.map((a) => (
                  <li key={a.id}>
                    <Link href={`/catalog/${a.conference_id}`} className="font-medium text-blue-700 hover:underline">
                      {a.title}
                    </Link>
                    <span className="block text-muted">
                      {a.due_date ? (
                        <>
                          {formatDate(a.due_date)} · <DaysLeft days={daysUntil(a.due_date)} /> · {a.centers?.code ?? "All centers"}
                        </>
                      ) : (
                        a.detail
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Alert Windows" aside={<span className="text-xs text-muted">In-app and email</span>}>
            {deadlineAlerts.length === 0 ? (
              <p className="text-sm text-muted">No reminder windows configured.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {deadlineAlerts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-medium">{a.name}</span>
                      <span className="block text-muted">
                        {[...a.reminder_days].sort((x, y) => y - x).join(" / ")} days before · {a.centers?.code ?? "All centers"}
                      </span>
                    </span>
                    {a.is_enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">
              Alerts show the conference, deadline type and date, days remaining, and the responsible center. The
              deadline owner and admins also get them by email.
            </p>
          </Card>

          {can(user.role, "deadlines:edit") && (
            <Card title="Add Deadline">
              {editions.length === 0 ? (
                <p className="text-sm text-muted">Add a conference edition in the catalog first.</p>
              ) : (
                <ActionForm action={addDeadline} submitLabel="Add Deadline">
                  <Field label="Edition">
                    <Select name="edition_id" required options={editions} />
                  </Field>
                  <Field label="Deadline type">
                    <Select name="deadline_type" required options={types.map((t) => ({ value: t.code, label: t.label }))} />
                  </Field>
                  <Field label="Date">
                    <Input name="due_date" type="date" required />
                  </Field>
                  <Field label="Center">
                    <Select name="center_id" placeholder="All centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                  </Field>
                  <Field label="Verification">
                    <Select name="verification_status" defaultValue="unverified" options={options(VERIFICATION_LABELS)} />
                  </Field>
                </ActionForm>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
