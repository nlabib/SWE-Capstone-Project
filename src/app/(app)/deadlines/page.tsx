import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { createCalendarFeed, removeCalendarFeed } from "@/lib/actions/calendar";
import { addDeadline, setDeadlineDone } from "@/lib/actions/deadlines";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import {
  getMyCalendarFeed,
  listAlertConfigurations,
  listCenters,
  listDeadlines,
  listDeadlineTypes,
  listEditionOptions,
  listRecentAlerts,
} from "@/lib/data";
import { daysUntil, formatDate, options, VERIFICATION_LABELS } from "@/lib/domain";
import { appUrl } from "@/lib/jobs/format";

function DaysLeft({ days }: { days: number }) {
  if (days < 0) return <Badge tone="red">{days === -1 ? "1 day over" : `${-days} days over`}</Badge>;
  const tone = days <= 7 ? "red" : days <= 30 ? "amber" : "gray";
  return <Badge tone={tone}>{days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`}</Badge>;
}

export const metadata: Metadata = { title: "Deadlines" };

type Group = "overdue" | "week" | "month" | "later" | "done";

const GROUPS: { key: Group; label: string }[] = [
  { key: "overdue", label: "Overdue" },
  { key: "week", label: "This week" },
  { key: "month", label: "Next 30 days" },
  { key: "later", label: "Later" },
  { key: "done", label: "Done" },
];

function groupOf(days: number, done: boolean): Group {
  if (done) return "done";
  if (days < 0) return "overdue";
  if (days <= 7) return "week";
  if (days <= 30) return "month";
  return "later";
}

/** Where calendar apps reach this site: APP_URL, else the address this page was opened on. */
async function siteOrigin() {
  const configured = appUrl();
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function DeadlinesPage({ searchParams }: PageProps<"/deadlines">) {
  await connection(); // days remaining depend on today's date
  const user = await requireUser();
  const params = await searchParams;
  const showPast = params.past === "1";
  const centerParam = Array.isArray(params.center) ? params.center[0] : params.center;
  const [deadlines, editions, types, centers, alerts, recentAlerts, feed, origin] = await Promise.all([
    listDeadlines({ upcomingOnly: !showPast, includeOverdue: true }),
    listEditionOptions(),
    listDeadlineTypes(),
    listCenters(),
    listAlertConfigurations(),
    listRecentAlerts(),
    getMyCalendarFeed(),
    siteOrigin(),
  ]);
  // Deadlines with no center apply to every center, so they stay in a filtered list.
  const center = centers.find((c) => c.code === centerParam)?.code;
  const shown = center ? deadlines.filter((d) => !d.center || d.center === center) : deadlines;
  const grouped = GROUPS.map((g) => ({
    ...g,
    items: shown.filter((d) => groupOf(daysUntil(d.dueDate), !!d.completedAt) === g.key),
  })).filter((g) => g.items.length > 0);
  const href = (next: { past?: boolean; center?: string }) => {
    const q = new URLSearchParams();
    if (next.past ?? showPast) q.set("past", "1");
    const c = "center" in next ? next.center : center;
    if (c) q.set("center", c);
    const qs = q.toString();
    return qs ? `/deadlines?${qs}` : "/deadlines";
  };
  const deadlineAlerts = alerts.filter((a) => a.kind !== "new_conference");
  const feedUrl = (scope: string) => (feed ? `${origin}/api/calendar/${feed.token}?scope=${encodeURIComponent(scope)}` : "");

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
            <div className="flex flex-wrap items-center gap-2">
              <nav aria-label="Center" className="flex rounded-lg border border-line bg-zinc-50 p-0.5">
                {[{ code: undefined, label: "All centers" }, ...centers.map((c) => ({ code: c.code, label: c.code }))].map((c) => (
                  <Link
                    key={c.label}
                    href={href({ center: c.code })}
                    className={pill(center === c.code)}
                    aria-current={center === c.code ? "true" : undefined}
                  >
                    {c.label}
                  </Link>
                ))}
              </nav>
              <nav aria-label="Which deadlines" className="flex rounded-lg border border-line bg-zinc-50 p-0.5">
                <Link href={href({ past: false })} className={pill(!showPast)} aria-current={!showPast ? "true" : undefined}>
                  Upcoming
                </Link>
                <Link href={href({ past: true })} className={pill(showPast)} aria-current={showPast ? "true" : undefined}>
                  All
                </Link>
              </nav>
            </div>
          }
        >
          {shown.length === 0 ? (
            <EmptyState
              icon="calendar"
              title={`${showPast ? "No deadlines recorded" : "No upcoming deadlines"}${center ? ` for ${center}` : ""}`}
            >
              {center ? (
                <Link href={href({ center: undefined })} className="font-medium text-blue-700 hover:underline">
                  Show every center
                </Link>
              ) : canEdit ? (
                "Add one with the form on this page."
              ) : (
                "Deadlines appear here once an admin records them."
              )}
            </EmptyState>
          ) : (
            <Table head={["Deadline", "Date", "Time left", "Center", "Verification"]} minWidth={600} stack>
              {grouped.map((g) => [
                <tr key={g.key} className="bg-zinc-50/80 hover:bg-zinc-50/80">
                  <td colSpan={5} className="px-5 py-2 text-xs font-semibold tracking-wide text-ink uppercase">
                    {g.label}{" "}
                    <span className="font-medium text-muted">
                      · {g.items.length}
                    </span>
                  </td>
                </tr>,
                ...g.items.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <span className="block font-medium text-ink">{d.type}</span>
                    <Link href={`/catalog/${d.conferenceId}`} className="text-sm text-blue-700 hover:underline">
                      {d.edition}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(d.dueDate)}</Td>
                  <Td>
                    {d.completedAt ? (
                      <span title={`Marked done ${formatDate(d.completedAt)}${d.completedBy ? ` by ${d.completedBy}` : ""}`}>
                        <Badge tone="green">Done</Badge>
                      </span>
                    ) : (
                      <DaysLeft days={daysUntil(d.dueDate)} />
                    )}
                    {canEdit && (
                      <form action={setDeadlineDone.bind(null, d.id, !d.completedAt)} className="mt-1.5">
                        <button type="submit" className="text-xs font-medium whitespace-nowrap text-blue-700 hover:underline">
                          {d.completedAt ? "Undo" : "Mark done"}
                          <span className="sr-only">: {d.type}, {d.edition}</span>
                        </button>
                      </form>
                    )}
                  </Td>
                  <Td>{d.center ?? "All"}</Td>
                  <Td>
                    <VerificationBadge status={d.verification} />
                  </Td>
                </tr>
                )),
              ])}
            </Table>
          )}
        </Card>

        <div className="min-w-0 space-y-4">
          {canEdit && (
            <Disclosure id="add-deadline" title="Add a deadline" description="Registration, submission, travel approval and so on." defaultOpen={deadlines.length === 0}>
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

          <Card id="calendar" title="Add to your calendar" description="Download deadlines and conference dates for Outlook, Google or Apple Calendar.">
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

            <div className="mt-4 border-t border-line pt-4">
              <h3 className="text-sm font-medium text-ink">Subscribe instead</h3>
              <p className="mt-0.5 text-sm text-muted">
                A private link your calendar app checks every few hours, so changes show up on their own.
              </p>
              {feed ? (
                <>
                  <ul className="mt-3 space-y-3">
                    {[
                      { scope: "mine", label: "Conferences I'm attending" },
                      ...centers.map((c) => ({ scope: c.code, label: c.code })),
                      { scope: "all", label: "Everything" },
                    ].map(({ scope, label }) => (
                      <li key={scope}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <label className="text-xs font-medium text-ink" htmlFor={`feed-${scope}`}>
                            {label}
                          </label>
                          <span className="flex gap-3">
                            <a href={feedUrl(scope).replace(/^https?:/, "webcal:")} className="text-xs text-blue-700 hover:underline">
                              Calendar app<span className="sr-only">: {label}</span>
                            </a>
                            <a
                              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feedUrl(scope).replace(/^https?:/, "webcal:"))}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-blue-700 hover:underline"
                            >
                              Google Calendar
                              <span className="sr-only">: {label} (opens in a new tab)</span>
                            </a>
                          </span>
                        </div>
                        <Input id={`feed-${scope}`} readOnly value={feedUrl(scope)} className="mt-1 font-mono text-xs" />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted">
                    Anyone with the link can see these dates, so keep it to yourself. Made {formatDate(feed.created_at)}
                    {feed.last_used_at ? `, last read by a calendar app ${formatDate(feed.last_used_at)}` : ", not used yet"}.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={createCalendarFeed}>
                      <ConfirmButton size="sm" variant="secondary" confirm="Make a new link? Calendars using the old one stop updating until you add the new one.">
                        Reset link
                      </ConfirmButton>
                    </form>
                    <form action={removeCalendarFeed}>
                      <ConfirmButton size="sm" confirm="Turn off your calendar link? Calendars using it stop updating.">
                        Turn off
                      </ConfirmButton>
                    </form>
                  </div>
                </>
              ) : (
                <form action={createCalendarFeed} className="mt-3">
                  <Button type="submit" size="sm">
                    <Icon name="calendar" className="h-3.5 w-3.5" />
                    Make my subscription link
                  </Button>
                </form>
              )}
            </div>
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
                      {a.kind === "escalation" && <Badge tone="red">Not done</Badge>}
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

          <Card
            title="Reminder windows"
            description="Shown in the app, and emailed to the deadline owner and admins. Escalations go to supervisors and center coordinators when a deadline isn't marked done."
          >
            {deadlineAlerts.length === 0 ? (
              <EmptyState icon="clock" title="No reminder windows configured" compact />
            ) : (
              <ul className="-my-2 divide-y divide-line text-sm">
                {deadlineAlerts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>
                      <span className="font-medium text-ink">{a.name}</span>
                      {a.kind === "escalation" && (
                        <>
                          {" "}
                          <Badge tone="red">Escalation</Badge>
                        </>
                      )}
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
