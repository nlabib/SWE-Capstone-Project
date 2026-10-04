import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PendingSave } from "@/components/ui/pending-save";
import { Table, Td } from "@/components/ui/table";
import { listEditionOptions, listUpcomingDeadlines } from "@/lib/data";
import { ALERT_WINDOWS_DAYS, daysUntil, DEADLINE_TYPES, formatDate } from "@/lib/domain";

function DaysLeft({ days }: { days: number }) {
  if (days < 0) return <Badge>Passed</Badge>;
  const tone = days <= 7 ? "red" : days <= 30 ? "amber" : "gray";
  return <Badge tone={tone}>{days === 0 ? "Today" : `${days} days`}</Badge>;
}

export default async function DeadlinesPage() {
  await connection(); // days remaining depend on today's date
  const [deadlines, editionOptions] = await Promise.all([listUpcomingDeadlines(), listEditionOptions()]);

  return (
    <>
      <PageHeader title="Deadlines & Alerts" description="Every deadline type for every edition, with in-app reminder windows." />

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Edition Deadlines">
          <Table head={["Conference", "Deadline type", "Date", "Days left", "Center", "Verification", "Alerts"]}>
            {deadlines.map((d) => (
              <tr key={d.id}>
                <Td>
                  {d.conferenceName} {d.editionYear}
                </Td>
                <Td>{d.type}</Td>
                <Td>{formatDate(d.date)}</Td>
                <Td>
                  <DaysLeft days={daysUntil(d.date)} />
                </Td>
                <Td>{d.center}</Td>
                <Td>
                  <VerificationBadge status={d.verification} />
                </Td>
                <Td className="text-muted">{d.alertWindowsDays.join(" / ")} days</Td>
              </tr>
            ))}
          </Table>
        </Card>

        <div className="space-y-4">
          <Card title="Alert Windows" aside={<span className="text-xs text-muted">In-app</span>}>
            <fieldset>
              <legend className="sr-only">Default reminder windows</legend>
              <div className="space-y-2">
                {ALERT_WINDOWS_DAYS.map((w) => (
                  <label key={w} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" defaultChecked name="window" value={w} />
                    {w} days before
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 text-xs text-muted">
              Alerts show the conference, deadline type and date, days remaining, and the responsible center.
            </p>
          </Card>

          <Card title="Add Deadline">
            <form className="space-y-3">
              <Field label="Edition">
                <Select name="edition" options={editionOptions.map((e) => e.label)} />
              </Field>
              <Field label="Deadline type">
                <Select name="type" options={DEADLINE_TYPES} />
              </Field>
              <Field label="Date">
                <Input name="date" type="date" />
              </Field>
              <Field label="Center">
                <Select name="center" options={["CAC", "CDSA", "Both"]} />
              </Field>
              <PendingSave label="Add Deadline" />
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
