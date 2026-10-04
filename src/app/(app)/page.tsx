import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { InfoStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Stat } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getDashboardCounts, listDeadlines, listEditionsNeedingAttention, listReportSubscriptions } from "@/lib/data";
import { centerList, daysUntil, formatDate } from "@/lib/domain";

export default async function DashboardPage() {
  await connection(); // deadline countdowns depend on today's date
  const user = await requireUser();
  const isAdmin = can(user.role, "admin:manage");
  const [counts, attention, deadlines, subscriptions] = await Promise.all([
    getDashboardCounts(),
    listEditionsNeedingAttention(),
    listDeadlines({ upcomingOnly: true }),
    isAdmin ? listReportSubscriptions() : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Decision-relevant conference intelligence for CAC and CDSA."
        actions={
          <>
            <ButtonLink href="/reports">Export CSV</ButtonLink>
            {can(user.role, "conference:recommend") && (
              <ButtonLink href="/discover" variant="gold">
                + Add / Check Conference
              </ButtonLink>
            )}
          </>
        }
      />

      <p className="mb-6 rounded-lg border border-line bg-white px-4 py-3 text-sm text-muted">
        <span className="font-semibold text-foreground">Lifecycle:</span> Discover → Verify → Catalog → Evaluate →
        Plan / Budget → Monitor Deadlines → Attend → Document Outcomes → Follow Up → Use History
      </p>

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Known Conferences" value={counts.conferences} note="Active catalog entries" />
        <Stat
          label="Needs Review"
          value={counts.needsVerification + counts.pendingSubmissions}
          note={`${counts.pendingSubmissions} submitted, ${counts.needsVerification} editions to verify`}
        />
        <Stat label="Upcoming Deadlines" value={counts.upcomingDeadlines} note="Across all editions" />
        <Stat
          label="Director Reports"
          value={isAdmin ? subscriptions.filter((s) => s.is_enabled).length : "—"}
          note={isAdmin ? "Active recurring subscriptions" : "Visible to admins"}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Action Queue" aside={<span className="text-xs text-muted">Human review first</span>}>
          {attention.length === 0 && counts.pendingSubmissions === 0 ? (
            <p className="text-sm text-muted">
              Nothing needs attention.{" "}
              {counts.conferences === 0 && (
                <>
                  Start by{" "}
                  <Link href="/catalog/new" className="text-blue-700 hover:underline">
                    adding a conference
                  </Link>
                  .
                </>
              )}
            </p>
          ) : (
            <>
              {counts.pendingSubmissions > 0 && (
                <p className="mb-3 text-sm">
                  <Link href="/discover#review" className="font-medium text-blue-700 hover:underline">
                    {counts.pendingSubmissions} submission{counts.pendingSubmissions === 1 ? "" : "s"} waiting in the
                    review queue
                  </Link>
                </p>
              )}
              {attention.length > 0 && (
                <Table head={["Edition", "Center", "Information Status", "Next Action"]}>
                  {attention.slice(0, 8).map((item) => (
                    <tr key={item.id}>
                      <Td>
                        <Link href={`/catalog/${item.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                          {item.label}
                        </Link>
                      </Td>
                      <Td>{centerList(item.centers)}</Td>
                      <Td>
                        <InfoStatusBadge status={item.status} />
                      </Td>
                      <Td className="text-muted">{item.nextAction}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </>
          )}
        </Card>

        <Card
          title="Approaching Deadlines"
          aside={
            <Link href="/deadlines" className="text-sm text-blue-700 hover:underline">
              Open
            </Link>
          }
        >
          {deadlines.length === 0 ? (
            <p className="text-sm text-muted">No upcoming deadlines recorded.</p>
          ) : (
            <ul className="space-y-3">
              {deadlines.slice(0, 5).map((d) => (
                <li key={d.id} className="flex items-center gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-ink text-center leading-none text-white">
                    <span>
                      <span className="block text-lg font-bold">{daysUntil(d.dueDate)}</span>
                      <span className="text-[9px] uppercase tracking-wider text-gold">days</span>
                    </span>
                  </span>
                  <span className="text-sm">
                    <span className="block font-medium">{d.type}</span>
                    <span className="text-muted">
                      {d.edition} · {formatDate(d.dueDate)} · {d.center ?? "All centers"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
