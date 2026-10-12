import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/confirm-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Checkbox, Checkboxes, Field, FormSection, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { addReportSubscription, setSubscriptionEnabled, setSubscriptionFrequency } from "@/lib/actions/reports";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listReportSubscriptions, listThemes } from "@/lib/data";
import { FREQUENCY_LABELS, formatDate, options, REPORT_SECTIONS } from "@/lib/domain";
import { jobSettings } from "@/lib/jobs/run";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const user = await requireUser();
  const canConfigure = can(user.role, "reports:configure");
  const [subscriptions, centers, themes] = await Promise.all([
    canConfigure ? listReportSubscriptions() : Promise.resolve([]),
    listCenters(),
    listThemes(),
  ]);
  const sectionOptions = options(REPORT_SECTIONS);
  const emailReady = jobSettings().email;

  return (
    <>
      <PageHeader
        title="Director reports"
        description="Directors get a short recurring email with a CSV attached, so they don't need to sign in. Anyone can export a CSV."
      />

      <div className="space-y-4">
        {canConfigure && (
          <Card
            title="Recurring emails"
            description="Sent by a daily job when each one is due."
            aside={
              <Link href="/admin/notifications" className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
                Preview or send now
                <Icon name="arrowRight" className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {!emailReady && (
              <div className="mb-4">
                <Notice tone="warn">Email needs an API key, so sending is skipped for now. Schedules are still saved.</Notice>
              </div>
            )}
            {subscriptions.length === 0 ? (
              <EmptyState icon="mail" title="No recurring emails yet">
                Add a director below to start sending them a regular summary.
              </EmptyState>
            ) : (
              <Table head={["Recipient", "Center", "Frequency", "Covers", "Last / next send", ""]} minWidth={760}>
                {subscriptions.map((s) => (
                  <tr key={s.id} className={s.is_enabled ? "" : "text-zinc-500"}>
                    <Td>
                      {s.recipient_name && <span className="block font-medium text-ink">{s.recipient_name}</span>}
                      <span className="text-muted">{s.recipient_email}</span>
                    </Td>
                    <Td>{s.centers?.code ?? "All"}</Td>
                    <Td>
                      <form action={setSubscriptionFrequency.bind(null, s.id)} className="flex items-center gap-2">
                        <div className="w-44">
                          <Select
                            name="frequency"
                            defaultValue={s.frequency}
                            aria-label={`Frequency for ${s.recipient_email}`}
                            controlSize="sm"
                            options={options(FREQUENCY_LABELS)}
                          />
                        </div>
                        <SubmitButton size="sm" variant="ghost">
                          Save
                        </SubmitButton>
                      </form>
                    </Td>
                    <Td className="whitespace-nowrap">Next {s.reporting_period_days} days</Td>
                    <Td>
                      <span className="block">{s.last_sent_at ? formatDate(s.last_sent_at) : "Not sent yet"}</span>
                      {s.is_enabled ? (
                        <span className="text-muted">Next {s.next_send_at ? formatDate(s.next_send_at) : "daily run"}</span>
                      ) : (
                        <Badge>Paused</Badge>
                      )}
                    </Td>
                    <Td>
                      <form action={setSubscriptionEnabled.bind(null, s.id, !s.is_enabled)}>
                        <SubmitButton size="sm">{s.is_enabled ? "Pause" : "Resume"}</SubmitButton>
                      </form>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="mt-3 text-xs text-muted">Cadence is still to be confirmed with the sponsor; weekly is the default.</p>
          </Card>
        )}

        {canConfigure && (
          <Disclosure
            title="Add a recurring email"
            icon="mail"
            description="Choose who gets it, how often, and what it covers."
            defaultOpen={subscriptions.length === 0}
          >
            <ActionForm action={addReportSubscription} submitLabel="Save schedule" className="grid gap-y-5">
              <FormSection title="Recipient">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Email" required>
                    <Input name="recipient_email" type="email" required placeholder="director@kennesaw.edu" />
                  </Field>
                  <Field label="Name">
                    <Input name="recipient_name" />
                  </Field>
                </div>
              </FormSection>
              <FormSection title="Schedule">
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Center">
                    <Select name="center_id" placeholder="All centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                  </Field>
                  <Field label="Frequency">
                    <Select name="frequency" defaultValue="weekly" options={options(FREQUENCY_LABELS)} />
                  </Field>
                  <Field label="Looks ahead">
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
              </FormSection>
              <FormSection title="Sections" description="Untick anything this director doesn't need.">
                <Checkboxes name="sections" options={sectionOptions} defaultValues={sectionOptions.map((o) => o.value)} />
              </FormSection>
            </ActionForm>
          </Disclosure>
        )}

        <Card id="export" title="Export a CSV" description="Download conference information as a spreadsheet, filtered how you like.">
          <form action="/reports/export" method="get" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Center">
                <Select name="center" defaultValue="all" options={[{ value: "all", label: "All centers" }, ...centers.map((c) => ({ value: c.code, label: c.code }))]} />
              </Field>
              <Field label="Year">
                <Input name="year" type="number" placeholder="Any year" />
              </Field>
              <Field label="Theme">
                <Select name="theme" defaultValue="" placeholder="All themes" options={themes.map((t) => ({ value: t.name, label: t.name }))} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <Checkbox name="upcoming" value="1" label="Only editions with upcoming deadlines" />
                <Checkbox name="planned" value="1" label="Only editions with a planning record" />
              </div>
              <Button type="submit" variant="primary">
                <Icon name="download" />
                Download CSV
              </Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-muted">PDF reports are out of scope for Phase 1.</p>
        </Card>
      </div>
    </>
  );
}
