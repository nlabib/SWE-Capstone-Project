import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkboxes, Field, Input, Select } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { addReportSubscription, setSubscriptionEnabled, setSubscriptionFrequency } from "@/lib/actions/reports";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listReportSubscriptions } from "@/lib/data";
import { FREQUENCY_LABELS, formatDate, options, REPORT_SECTIONS } from "@/lib/domain";
import { jobSettings } from "@/lib/jobs/run";

export default async function ReportsPage() {
  const user = await requireUser();
  const canConfigure = can(user.role, "reports:configure");
  const [subscriptions, centers] = await Promise.all([
    canConfigure ? listReportSubscriptions() : Promise.resolve([]),
    listCenters(),
  ]);
  const sectionOptions = options(REPORT_SECTIONS);
  const emailReady = jobSettings().email;

  return (
    <>
      <PageHeader
        title="Director Reports"
        description="Directors get concise recurring emails with a CSV attached, so they don't need to log in."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        {canConfigure && (
          <Card title="Report Subscriptions" className="xl:col-span-2">
            {subscriptions.length === 0 ? (
              <p className="text-sm text-muted">No subscriptions yet.</p>
            ) : (
              <Table head={["Recipient", "Center", "Frequency", "Period", "Last / next send", "State", ""]}>
                {subscriptions.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      {s.recipient_name && <span className="block font-medium">{s.recipient_name}</span>}
                      <span className="text-muted">{s.recipient_email}</span>
                    </Td>
                    <Td>{s.centers?.code ?? "All"}</Td>
                    <Td>
                      <form action={setSubscriptionFrequency.bind(null, s.id)} className="flex items-center gap-2">
                        <select
                          name="frequency"
                          defaultValue={s.frequency}
                          aria-label={`Frequency for ${s.recipient_email}`}
                          className="rounded-md border border-line bg-white px-2 py-1 text-sm"
                        >
                          {options(FREQUENCY_LABELS).map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="text-sm text-blue-700 hover:underline">
                          Save
                        </button>
                      </form>
                    </Td>
                    <Td>Next {s.reporting_period_days} days</Td>
                    <Td>
                      <span className="block">{s.last_sent_at ? formatDate(s.last_sent_at) : "Not sent yet"}</span>
                      <span className="text-muted">
                        {s.is_enabled ? `Next ${s.next_send_at ? formatDate(s.next_send_at) : "daily run"}` : "Paused"}
                      </span>
                    </Td>
                    <Td>{s.is_enabled ? <Badge tone="green">Enabled</Badge> : <Badge>Paused</Badge>}</Td>
                    <Td>
                      <form action={setSubscriptionEnabled.bind(null, s.id, !s.is_enabled)}>
                        <button type="submit" className="text-sm text-blue-700 hover:underline">
                          {s.is_enabled ? "Pause" : "Resume"}
                        </button>
                      </form>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="mt-3 text-xs text-muted">
              Reports go out from a daily job when they&apos;re due.{" "}
              {emailReady ? "" : "Email needs an API key, so sending is skipped for now. "}
              <Link href="/admin/notifications" className="text-blue-700 hover:underline">
                Preview or send now
              </Link>
              . Cadence is still to be confirmed with the sponsor; weekly is the default.
            </p>
          </Card>
        )}

        {canConfigure && (
          <Card title="Recurring Director Email" aside={<span className="text-xs text-muted">CSV attached</span>}>
            <ActionForm action={addReportSubscription} submitLabel="Save Schedule">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Recipient email *">
                  <Input name="recipient_email" type="email" required />
                </Field>
                <Field label="Recipient name">
                  <Input name="recipient_name" />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Center">
                  <Select name="center_id" placeholder="All centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                </Field>
                <Field label="Frequency">
                  <Select name="frequency" defaultValue="weekly" options={options(FREQUENCY_LABELS)} />
                </Field>
                <Field label="Reporting period">
                  <Select
                    name="period_days"
                    defaultValue="90"
                    options={[
                      { value: "30", label: "Next 30 days" },
                      { value: "90", label: "Next 90 days" },
                      { value: "180", label: "Next 180 days" },
                    ]}
                  />
                </Field>
              </div>
              <fieldset>
                <legend className="text-sm font-medium">Sections</legend>
                <Checkboxes name="sections" options={sectionOptions} defaultValues={sectionOptions.map((o) => o.value)} />
              </fieldset>
            </ActionForm>
          </Card>
        )}

        <Card title="Manual CSV Export">
          <p className="mb-4 text-sm text-muted">Export filtered conference information without a report builder.</p>
          <form action="/reports/export" method="get" className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Center">
                <Select name="center" defaultValue="all" options={[{ value: "all", label: "All centers" }, ...centers.map((c) => ({ value: c.code, label: c.code }))]} />
              </Field>
              <Field label="Year">
                <Input name="year" type="number" placeholder="Any" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="upcoming" value="1" /> Only editions with upcoming deadlines
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="planned" value="1" /> Only editions with a planning record
            </label>
            <Button type="submit" variant="primary">
              Generate CSV
            </Button>
          </form>
          <p className="mt-3 text-xs text-muted">PDF reports are out of scope for Phase 1.</p>
        </Card>
      </div>
    </>
  );
}
