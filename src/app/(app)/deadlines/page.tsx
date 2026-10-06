import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { addDeadline } from "@/lib/actions/deadlines";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listAlertConfigurations, listCenters, listDeadlines, listDeadlineTypes, listEditionOptions, listRecentAlerts } from "@/lib/data";
import { daysUntil, formatDate, options, VERIFICATION_LABELS } from "@/lib/domain";

function DaysLeft({ days }: { days: number }) {
  if (days < 0) return <Badge>Passed</Badge>;
  const tone = days <= 7 ? "red" : days <= 30 ? "amber" : "gray";
  return <Badge tone={tone}>{days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`}</Badge>;
}

export const metadata: Metadata = { title: "Deadlines" };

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

  const canEdit = can(user.role, "deadlines:edit");
  const pill = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-ink text-white shadow-xs" : "text-zinc-600 hover:bg-zinc-100 hover:text-ink"
    }`;

  return (
    <>
      <PageHeader
        title="Deadlines & alerts"
        description="Every deadline for every edition, with how long is left. Reminders go out as each one gets close, and when dates, venue or fees change."
        actions={
          <ButtonLink href="/deadlines/calendar?scope=mine">
            <Icon name="calendar" />
            My calendar (.ics)
          </ButtonLink>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card
          title="Edition deadlines"
          aside={
            <nav aria-label="Which deadlines" className="flex rounded-lg border border-line bg-zinc-50 p-0.5">
              <Link href="/deadlines" className={pill(!showPast)} aria-current={!showPast ? "true" : undefined}>
                Upcoming
              </Link>
              <Link href="/deadlines?past=1" className={pill(showPast)} aria-current={showPast ? "true" : undefined}>
                All
              </Link>
            </nav>
          }
        >
          {deadlines.length === 0 ? (
            <EmptyState icon="calendar" title={showPast ? "No deadlines recorded" : "No upcoming deadlines"}>
              {canEdit ? "Add one with the form on this page." : "Deadlines appear here once an admin records them."}
            </EmptyState>
          ) : (
            <Table head={["Deadline", "Date", "Time left", "Center", "Verification"]} minWidth={600}>
              {deadlines.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <span className="block font-medium text-ink">{d.type}</span>
                    <Link href={`/catalog/${d.conferenceId}`} className="text-sm text-blue-700 hover:underline">
                      {d.edition}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(d.dueDate)}</Td>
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

        <div className="min-w-0 space-y-4">
          {canEdit && (
            <Disclosure title="Add a deadline" description="Registration, submission, travel approval and so on." defaultOpen={deadlines.length === 0}>
              {editions.length === 0 ? (
                <EmptyState icon="calendar" title="No editions yet" compact>
                  Add a conference edition in the catalog first.
                </EmptyState>
              ) : (
                <ActionForm action={addDeadline} submitLabel="Add deadline">
                  <Field label="Edition" required>
                    <Select name="edition_id" required options={editions} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Deadline type" required>
                      <Select name="deadline_type" required options={types.map((t) => ({ value: t.code, label: t.label }))} />
                    </Field>
                    <Field label="Date" required>
                      <Input name="due_date" type="date" required />
                    </Field>
                    <Field label="Center">
                      <Select name="center_id" placeholder="All centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                    </Field>
                    <Field label="Verification">
                      <Select name="verification_status" defaultValue="unverified" options={options(VERIFICATION_LABELS)} />
                    </Field>
                  </div>
                </ActionForm>
              )}
            </Disclosure>
          )}

          <Card title="Add to your calendar" description="Download deadlines and conference dates for Outlook, Google or Apple Calendar.">
            <ul className="flex flex-wrap gap-2">
              <li>
                <ButtonLink href="/deadlines/calendar?scope=mine" size="sm">
                  <Icon name="download" className="h-3.5 w-3.5" />
                  Conferences I&apos;m attending
                </ButtonLink>
              </li>
              {centers.map((c) => (
                <li key={c.id}>
                  <ButtonLink href={`/deadlines/calendar?scope=${c.code}`} size="sm">
                    <Icon name="download" className="h-3.5 w-3.5" />
                    {c.code}
                  </ButtonLink>
                </li>
              ))}
              <li>
                <ButtonLink href="/deadlines/calendar?scope=all" size="sm">
                  <Icon name="download" className="h-3.5 w-3.5" />
                  Everything
                </ButtonLink>
              </li>
            </ul>
            <p className="mt-2 text-xs text-muted">Download again after changes; the file is a snapshot.</p>
          </Card>

          <Card title="Recent alerts" description="Deadline reminders from the daily scan, and changes to dates, venue or fees.">
            {recentAlerts.length === 0 ? (
              <EmptyState icon="inbox" title="No alerts yet" compact />
            ) : (
              <ul className="-my-2 divide-y divide-line text-sm">
                {recentAlerts.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <Link href={`/catalog/${a.conference_id}`} className="font-medium text-blue-700 hover:underline">
                      {a.title}
                    </Link>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                      {a.kind === "change" && <Badge tone="amber">Changed</Badge>}
                      {a.due_date ? (
                        <>
                          {formatDate(a.due_date)} <DaysLeft days={daysUntil(a.due_date)} /> {a.centers?.code ?? "All centers"}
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

          <Card title="Reminder windows" description="Shown in the app, and emailed to the deadline owner and admins.">
            {deadlineAlerts.length === 0 ? (
              <EmptyState icon="clock" title="No reminder windows configured" compact />
            ) : (
              <ul className="-my-2 divide-y divide-line text-sm">
                {deadlineAlerts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>
                      <span className="font-medium text-ink">{a.name}</span>
                      <span className="block text-muted">
                        {[...a.reminder_days].sort((x, y) => y - x).join(" / ")} days before · {a.centers?.code ?? "All centers"}
                      </span>
                    </span>
                    {a.is_enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
