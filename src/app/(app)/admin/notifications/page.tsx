import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { runJobNow, sendReportNow } from "@/lib/actions/jobs";
import { requireRole } from "@/lib/auth/session";
import { listEmailDeliveries, listJobRuns } from "@/lib/data";
import { FREQUENCY_LABELS, formatDate } from "@/lib/domain";
import { buildAlertEmails, planAlerts } from "@/lib/jobs/alerts";
import { buildReport, listSubscriptionsForJob, loadReportData } from "@/lib/jobs/reports";
import { JOB_LABELS, jobSettings, type JobName } from "@/lib/jobs/run";
import { isDue } from "@/lib/jobs/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Alerts & report emails" };

const SCHEDULES: Record<JobName, string> = {
  deadline_alerts: "Daily, 12:00 UTC",
  director_reports: "Daily check, 13:00 UTC; each subscription's frequency decides when it sends",
  site_recheck: "Daily, 11:00 UTC; up to 12 official websites not checked in 30 days. New details go to Discover for review",
};

function formatTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

function summaryText(job: string, summary: unknown): string {
  const s = (summary ?? {}) as Record<string, number | string | undefined>;
  if (job === "deadline_alerts" && s.alertsRaised != null) {
    const chat = s.chat === "sent" ? ", posted to team chat or text" : s.chat === "failed" ? `, team chat or text failed (${s.chatNote})` : "";
    return `${s.alertsRaised} alerts${s.alertsRetried ? ` (+${s.alertsRetried} retried)` : ""}, ${s.emailsSent} sent, ${s.emailsSkipped} skipped, ${s.emailsFailed} failed${chat}`;
  }
  if (job === "director_reports" && s.due != null) {
    return `${s.due} due, ${s.sent} sent, ${s.skipped} skipped, ${s.failed} failed`;
  }
  if (job === "site_recheck" && s.checked != null) {
    return `${s.checked} sites checked: ${s.withChanges} with new details, ${s.unchanged} unchanged, ${s.failed} couldn't load${s.deferred ? `, ${s.deferred} left for next run` : ""}`;
  }
  return "";
}

const statusTone = { ok: "green", sent: "green", running: "blue", skipped: "amber", failed: "red" } as const;

// Dry run of both scheduled jobs: what the next run would raise and send,
// read with the admin's own access. Nothing is written or sent from here
// except by the explicit Run now / Send now buttons.
export default async function NotificationsPage() {
  await requireRole("admin");
  await connection(); // previews depend on today's date
  const now = new Date();
  const db = await createClient();
  const [alerts, subscriptions, reportData, runs, deliveries] = await Promise.all([
    planAlerts(db, now),
    listSubscriptionsForJob(db),
    loadReportData(db, now),
    listJobRuns(),
    listEmailDeliveries(),
  ]);
  const alertEmails = buildAlertEmails(alerts);
  const reports = subscriptions.map((sub) => ({ sub, due: isDue(sub, now), report: buildReport(sub, reportData, now) }));
  const settings = jobSettings();
  const lastRun = (job: JobName) => runs.find((r) => r.job === job);

  return (
    <>
      <PageHeader
        title="Alerts & report emails"
        breadcrumbs={[{ label: "Admin", href: "/admin" }]}
        description="Preview what the daily jobs would raise and send, run them now, and see what went out."
      />

      <div className="space-y-4">
        {!settings.email && (
          <Notice tone="warn">
            Email isn&apos;t set up. To send from a mailbox you already have (KSU Outlook or Gmail), add SMTP_HOST,
            SMTP_USER and SMTP_PASS in Vercel; RESEND_API_KEY also works. Until then the jobs still raise in-app alerts
            and skip every email without failing.
          </Notice>
        )}
        {!(settings.cronSecret && settings.serviceKey) && (
          <Notice tone="warn">
            The daily jobs need {[!settings.cronSecret && "CRON_SECRET", !settings.serviceKey && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean).join(" and ")} in
            Vercel before they can run. The previews below work without them.
          </Notice>
        )}

        <Card title="Where alerts go" description="Every alert shows on the Deadlines page. These channels carry them further.">
          <ul className="grid gap-3 text-sm sm:grid-cols-3">
            <li className="rounded-lg border border-line p-3">
              <p className="flex items-center justify-between gap-2 font-medium text-ink">
                Email {settings.email ? <Badge tone="green">On</Badge> : <Badge tone="amber">Not set up</Badge>}
              </p>
              <p className="mt-1 text-muted">One digest per person: deadline owners, admins, supervisors and coordinators.{" "}
                {settings.email ? `Sent from ${settings.emailFrom}.` : "Set SMTP_HOST, SMTP_USER and SMTP_PASS."}</p>
            </li>
            <li className="rounded-lg border border-line p-3">
              <p className="flex items-center justify-between gap-2 font-medium text-ink">
                Teams or Slack (optional extra) {settings.chat ? <Badge tone="green">On</Badge> : <Badge tone="amber">Needs webhook URL</Badge>}
              </p>
              <p className="mt-1 text-muted">
                A short post to one channel listing each run&apos;s new alerts. Set ALERTS_WEBHOOK_URL to a Teams Workflows or Slack
                incoming webhook.
              </p>
            </li>
            <li className="rounded-lg border border-line p-3">
              <p className="flex items-center justify-between gap-2 font-medium text-ink">
                Text messages (optional extra) {settings.sms ? <Badge tone="green">On</Badge> : <Badge tone="amber">Needs Twilio settings</Badge>}
              </p>
              <p className="mt-1 text-muted">
                The same short digest as a text message (Twilio). Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and SMS_TO (the
                numbers to text, comma-separated).
              </p>
            </li>
          </ul>
        </Card>

        <Card title="Scheduled jobs">
          <ul className="divide-y divide-line">
            {(Object.keys(JOB_LABELS) as JobName[]).map((job) => {
              const run = lastRun(job);
              return (
                <li key={job} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="text-sm">
                    <p className="font-medium text-ink">{JOB_LABELS[job]}</p>
                    <p className="text-muted">{SCHEDULES[job]}</p>
                    <p className="mt-1 text-muted">
                      {run ? (
                        <>
                          Last run {formatTime(run.started_at)} ({run.trigger}){" "}
                          <Badge tone={statusTone[run.status as keyof typeof statusTone] ?? "gray"}>{run.status}</Badge>{" "}
                          {run.error ?? summaryText(job, run.summary)}
                        </>
                      ) : (
                        "Hasn't run yet."
                      )}
                    </p>
                  </div>
                  <ActionForm action={runJobNow.bind(null, job)} submitLabel="Run now" variant="secondary" className="flex justify-end">
                    {null}
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card
          title="Preview: alerts the next run would raise"
          aside={<Badge>{alerts.length} new · {alertEmails.length} emails</Badge>}
        >
          {alerts.length === 0 ? (
            <EmptyState icon="checkCircle" title="Nothing new to alert" compact>
              Deadlines alert once per reminder window; new conferences once each.
            </EmptyState>
          ) : (
            <Table head={["Alert", "Details", "Rule", "Email to"]}>
              {alerts.map((a) => (
                <tr key={a.dedupeKey}>
                  <Td>
                    <Link href={`/catalog/${a.conferenceId}`} className="text-blue-700 hover:underline">
                      {a.title}
                    </Link>
                  </Td>
                  <Td>{a.detail}</Td>
                  <Td>
                    {a.configName}
                    {a.windowDays != null && <span className="block text-muted">{a.windowDays}-day window</span>}
                  </Td>
                  <Td>{a.recipients.length ? a.recipients.join(", ") : <span className="text-muted">In-app only</span>}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Preview: director reports" aside={<Badge tone={reports.some((r) => r.due) ? "amber" : "gray"}>{reports.filter((r) => r.due).length} due now</Badge>}>
          {reports.length === 0 ? (
            <EmptyState icon="mail" title="No recurring emails switched on" compact>
              Add one on the{" "}
              <Link href="/reports" className="text-blue-700 hover:underline">
                Reports
              </Link>{" "}
              page.
            </EmptyState>
          ) : (
            <ul className="space-y-4">
              {reports.map(({ sub, due, report }) => (
                <li key={sub.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="text-sm">
                      <p className="font-medium text-ink">{report.subject}</p>
                      <p className="text-muted">
                        To {sub.recipient_name ? `${sub.recipient_name} <${sub.recipient_email}>` : sub.recipient_email} ·{" "}
                        {FREQUENCY_LABELS[sub.frequency]} · next {due ? "run (due now)" : formatDate(sub.next_send_at)}
                        {sub.last_sent_at && ` · last sent ${formatDate(sub.last_sent_at)}`}
                      </p>
                      <p className="mt-1 text-muted">
                        {report.sections.map((s) => `${s.title}: ${s.items.length}`).join(" · ")}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      {report.csv && (
                        <a href={`/admin/notifications/report-csv?id=${sub.id}`} className="text-sm text-blue-700 hover:underline">
                          Download CSV preview
                        </a>
                      )}
                      <ActionForm action={sendReportNow.bind(null, sub.id)} submitLabel="Send now" variant="secondary" className="flex justify-end">
                        {null}
                      </ActionForm>
                    </div>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-blue-700 hover:underline">Show email</summary>
                    <iframe
                      title={`Email preview for ${sub.recipient_email}`}
                      sandbox=""
                      srcDoc={report.html}
                      className="mt-2 h-[32rem] w-full rounded-lg border border-line bg-white"
                    />
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent emails">
          {deliveries.length === 0 ? (
            <EmptyState icon="mail" title="No emails attempted yet" compact />
          ) : (
            <Table head={["When", "To", "Subject", "Status"]}>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <Td>{formatTime(d.created_at)}</Td>
                  <Td>{d.recipient_email}</Td>
                  <Td>{d.subject}</Td>
                  <Td>
                    <Badge tone={statusTone[d.status as keyof typeof statusTone] ?? "gray"}>{d.status}</Badge>
                    {d.error && <span className="block text-xs text-muted">{d.error}</span>}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
