import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PendingSave } from "@/components/ui/pending-save";
import { Table, Td } from "@/components/ui/table";
import { listReportSubscriptions } from "@/lib/data";

const SECTIONS = [
  "Newly added conferences",
  "Under evaluation",
  "Upcoming deadlines",
  "Decisions required",
  "Planned / approved",
  "Estimated budget",
  "Recent outcomes",
  "Follow-up actions",
];

export default async function ReportsPage() {
  const subscriptions = await listReportSubscriptions();

  return (
    <>
      <PageHeader
        title="Director Reports"
        description="Directors get concise recurring emails with a CSV attached, so they don't need to log in."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Report Subscriptions" className="xl:col-span-2">
          <Table head={["Recipient", "Center", "Frequency", "Period", "State"]}>
            {subscriptions.map((s) => (
              <tr key={s.id}>
                <Td>{s.recipient}</Td>
                <Td>{s.center}</Td>
                <Td>{s.frequency}</Td>
                <Td>{s.period}</Td>
                <Td>{s.enabled ? <Badge tone="green">Enabled</Badge> : <Badge>Paused</Badge>}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-3 text-xs text-muted">
            Scheduled sending and email delivery aren&apos;t set up yet. Recipients and cadence are confirmed with the
            sponsor.
          </p>
        </Card>

        <Card title="Recurring Director Email" aside={<span className="text-xs text-muted">CSV attached</span>}>
          <form className="space-y-3">
            <Field label="Recipient email">
              <Input name="recipient" type="email" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Center">
                <Select name="center" options={["CAC", "CDSA"]} />
              </Field>
              <Field label="Frequency">
                <Select name="frequency" options={["Weekly", "Monthly"]} />
              </Field>
              <Field label="Reporting period">
                <Select name="period" options={["Next 30 days", "Next 90 days", "Current planning cycle"]} />
              </Field>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Sections</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {SECTIONS.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="sections" value={s} defaultChecked />
                    {s}
                  </label>
                ))}
              </div>
            </fieldset>
            <PendingSave label="Save Schedule" />
          </form>
        </Card>

        <Card title="Manual CSV Export">
          <p className="mb-4 text-sm text-muted">Export filtered conference information without a report builder.</p>
          <form action="/reports/export" method="get" className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Center">
                <select name="center" className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
                  <option value="all">All centers</option>
                  <option value="CAC">CAC</option>
                  <option value="CDSA">CDSA</option>
                </select>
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
