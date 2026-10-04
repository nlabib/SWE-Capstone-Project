import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { InfoStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Stat } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import {
  listActionQueue,
  listConferences,
  listReportSubscriptions,
  listReviewQueue,
  listUpcomingDeadlines,
} from "@/lib/data";
import { daysUntil, formatDate } from "@/lib/domain";
import { connection } from "next/server";

export default async function DashboardPage() {
  await connection(); // deadline countdowns depend on today's date
  const [conferences, review, deadlines, subscriptions, queue] = await Promise.all([
    listConferences(),
    listReviewQueue(),
    listUpcomingDeadlines(),
    listReportSubscriptions(),
    listActionQueue(),
  ]);
  const upcoming = deadlines.filter((d) => daysUntil(d.date) >= 0);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Decision-relevant conference intelligence for CAC and CDSA."
        actions={
          <>
            <ButtonLink href="/reports">Export CSV</ButtonLink>
            <ButtonLink href="/discover" variant="gold">
              + Add / Check Conference
            </ButtonLink>
          </>
        }
      />

      <p className="mb-6 rounded-lg border border-line bg-white px-4 py-3 text-sm text-muted">
        <span className="font-semibold text-foreground">Lifecycle:</span> Discover → Verify → Catalog → Evaluate →
        Plan / Budget → Monitor Deadlines → Attend → Document Outcomes → Follow Up → Use History
      </p>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Known Conferences" value={conferences.length} note="Full list arrives with the legacy import" />
        <Stat label="Needs Verification" value={review.length} note="Editions awaiting human review" />
        <Stat label="Upcoming Deadlines" value={upcoming.length} note="Across all editions" />
        <Stat
          label="Director Reports"
          value={subscriptions.filter((s) => s.enabled).length}
          note="Active recurring subscriptions"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Action Queue" aside={<span className="text-xs text-muted">Human review first</span>}>
          <Table head={["Item", "Center", "Information Status", "Next Action"]}>
            {queue.map((item) => (
              <tr key={item.id}>
                <Td>
                  <Link href={item.href} className="font-medium text-blue-700 hover:underline">
                    {item.label}
                  </Link>
                </Td>
                <Td>{item.center}</Td>
                <Td>
                  <InfoStatusBadge status={item.informationStatus} />
                </Td>
                <Td className="text-muted">{item.nextAction}</Td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card
          title="Approaching Deadlines"
          aside={
            <Link href="/deadlines" className="text-sm text-blue-700 hover:underline">
              Open
            </Link>
          }
        >
          <ul className="space-y-3">
            {upcoming.slice(0, 5).map((d) => (
              <li key={d.id} className="flex items-center gap-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-ink text-center leading-none text-white">
                  <span>
                    <span className="block text-lg font-bold">{daysUntil(d.date)}</span>
                    <span className="text-[9px] uppercase tracking-wider text-gold">days</span>
                  </span>
                </span>
                <span className="text-sm">
                  <span className="block font-medium">{d.type}</span>
                  <span className="text-muted">
                    {d.conferenceName} {d.editionYear} · {formatDate(d.date)} · {d.center}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
