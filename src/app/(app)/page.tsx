import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { InfoStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardLink, EmptyState, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getDashboardCounts, listDeadlines, listEditionsNeedingAttention, listReportSubscriptions } from "@/lib/data";
import { centerList, daysUntil, formatDate } from "@/lib/domain";

// The sponsor lifecycle (SDS 6.1), each step linked to where it happens.
const LIFECYCLE: { label: string; href: string }[] = [
  { label: "Discover", href: "/discover" },
  { label: "Verify", href: "/discover#review" },
  { label: "Catalog", href: "/catalog" },
  { label: "Evaluate & budget", href: "/plan" },
  { label: "Track deadlines", href: "/deadlines" },
  { label: "Report outcomes", href: "/outcomes" },
];

function DaysChip({ days }: { days: number }) {
  const late = days < 0;
  const tone = late
    ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/30"
    : days <= 7
      ? "bg-red-600 text-white"
      : days <= 30
        ? "bg-gold text-ink"
        : "bg-ink text-white";
  const n = Math.abs(days);
  return (
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg text-center leading-none ${tone}`}>
      <span>
        <span className="block text-base font-bold">{days === 0 ? "!" : n}</span>
        <span className="text-[9px] font-semibold uppercase tracking-wider opacity-80">
          {days === 0 ? "today" : late ? "late" : n === 1 ? "day" : "days"}
        </span>
      </span>
    </span>
  );
}

export default async function DashboardPage() {
  await connection(); // deadline countdowns depend on today's date
  const user = await requireUser();
  const isAdmin = can(user.role, "admin:manage");
  const canEditCatalog = can(user.role, "catalog:edit");
  const canRecommend = can(user.role, "conference:recommend");
  const [counts, attention, allDeadlines, subscriptions] = await Promise.all([
    getDashboardCounts(),
    listEditionsNeedingAttention(),
    // Overdue deadlines nobody marked done are the most urgent, so keep them.
    listDeadlines({ upcomingOnly: true, includeOverdue: true }),
    isAdmin ? listReportSubscriptions() : Promise.resolve([]),
  ]);
  // Done and rejected deadlines aren't approaching work.
  const deadlines = allDeadlines.filter((d) => !d.completedAt && d.verification !== "rejected");
  const firstName = user.fullName?.split(/\s+/)[0];
  const needsReview = counts.needsVerification + counts.pendingSubmissions;
  const overdue = deadlines.filter((d) => daysUntil(d.dueDate) < 0).length;
  const soon = deadlines.filter((d) => daysUntil(d.dueDate) <= 14).length - overdue;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Dashboard"}
        description="Here's what needs attention across CAC and CDSA conferences."
        actions={
          <>
            <ButtonLink href="/reports#export">
              <Icon name="download" />
              Export CSV
            </ButtonLink>
            {canEditCatalog ? (
              <ButtonLink href="/catalog/new" variant="gold">
                <Icon name="plus" />
                Add conference
              </ButtonLink>
            ) : canRecommend ? (
              <ButtonLink href="/discover" variant="gold">
                <Icon name="plus" />
                Recommend a conference
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Conferences" value={counts.conferences} note="Active in the catalog" icon="catalog" href="/catalog" />
        <Stat
          label="Needs review"
          value={needsReview}
          note={`${counts.pendingSubmissions} submitted · ${counts.needsVerification} to verify`}
          icon="inbox"
          href={counts.pendingSubmissions > 0 ? "/discover#review" : "/catalog"}
          highlight={needsReview > 0}
        />
        <Stat
          label="Upcoming deadlines"
          value={counts.upcomingDeadlines}
          note={[
            overdue > 0 && `${overdue} overdue`,
            soon > 0 ? `${soon} in the next 2 weeks` : "None in the next 2 weeks",
          ]
            .filter(Boolean)
            .join(" · ")}
          icon="clock"
          href="/deadlines"
          highlight={soon > 0 || overdue > 0}
        />
        {isAdmin ? (
          <Stat
            label="Director reports"
            value={subscriptions.filter((s) => s.is_enabled).length}
            note="Active recurring emails"
            icon="mail"
            href="/reports"
          />
        ) : (
          <Stat label="Your role" value={<span className="text-xl">{user.role === "viewer" ? "Read-only" : "Contributor"}</span>} icon="users" />
        )}
      </div>

      {counts.conferences === 0 && canEditCatalog && (
        <Card title="Get started" description="Three steps to a working catalog." className="mb-6">
          <ol className="grid gap-3 md:grid-cols-3">
            {[
              { n: 1, title: "Add a conference", text: "Its name, website, themes and which centers care about it.", href: "/catalog/new" },
              { n: 2, title: "Add this year's edition", text: "Dates, location and where the information came from.", href: "/catalog" },
              { n: 3, title: "Record its deadlines", text: "Reminders then show up here and in director reports.", href: "/deadlines" },
            ].map((s) => (
              <li key={s.n}>
                <Link href={s.href} className="flex h-full gap-3 rounded-lg border border-line p-4 transition hover:border-zinc-300 hover:bg-zinc-50">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-ink">{s.n}</span>
                  <span>
                    <span className="block text-sm font-semibold text-ink">{s.title}</span>
                    <span className="block text-sm text-muted">{s.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card
          title="Action queue"
          description="Editions whose information still needs a person."
        >
          {counts.pendingSubmissions > 0 && (
            <Link
              href="/discover#review"
              className="mb-4 flex items-center gap-3 rounded-lg border border-gold-dark/50 bg-gold/10 px-4 py-3 text-sm transition hover:bg-gold/20"
            >
              <Icon name="inbox" className="h-5 w-5 text-ink" />
              <span className="flex-1">
                <span className="font-semibold text-ink">
                  {counts.pendingSubmissions} submission{counts.pendingSubmissions === 1 ? "" : "s"}
                </span>{" "}
                waiting in the review queue
              </span>
              <Icon name="chevronRight" className="text-zinc-500" />
            </Link>
          )}
          {attention.length === 0 ? (
            <EmptyState icon="checkCircle" title="All caught up" compact={counts.pendingSubmissions > 0}>
              {counts.conferences === 0
                ? "Once conferences are in the catalog, editions that need research or verification show up here."
                : "No editions need research or verification right now."}
            </EmptyState>
          ) : (
            <Table head={["Edition", "Center", "Status", "Next step"]} stack>
              {attention.slice(0, 8).map((item) => (
                <tr key={item.id}>
                  <Td>
                    <Link href={`/catalog/${item.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                      {item.label}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap">{centerList(item.centers)}</Td>
                  <Td>
                    <InfoStatusBadge status={item.status} />
                  </Td>
                  <Td className="text-muted">{item.nextAction}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card
          title="Approaching deadlines"
          description={overdue > 0 ? `${overdue} past due and not marked done yet.` : undefined}
          aside={<CardLink href="/deadlines">All deadlines</CardLink>}>
          {deadlines.length === 0 ? (
            <EmptyState icon="calendar" title="No upcoming deadlines">
              Deadlines added to conference editions appear here with a countdown.
            </EmptyState>
          ) : (
            <ul className="-my-2 divide-y divide-line">
              {deadlines.slice(0, 6).map((d) => (
                <li key={d.id}>
                  <Link href={`/catalog/${d.conferenceId}`} className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-3 hover:bg-zinc-50">
                    <DaysChip days={daysUntil(d.dueDate)} />
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-medium text-ink">
                        {d.edition} · {d.type}
                      </span>
                      <span className={daysUntil(d.dueDate) < 0 ? "text-red-700" : "text-muted"}>
                        {formatDate(d.dueDate)} · {d.center ?? "All centers"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section aria-labelledby="lifecycle" className="mt-6 rounded-xl border border-line bg-white px-5 py-4 shadow-sm">
        <h2 id="lifecycle" className="text-sm font-semibold text-ink">
          How a conference moves through the platform
        </h2>
        <ol className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {LIFECYCLE.map((step, i) => (
            <li key={step.label} className="flex items-center gap-2">
              <Link
                href={step.href}
                className="flex flex-1 items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:border-zinc-300 hover:bg-zinc-50 sm:flex-none"
              >
                <span className="grid h-5 w-5 place-items-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-600">{i + 1}</span>
                {step.label}
              </Link>
              {i < LIFECYCLE.length - 1 && <Icon name="chevronRight" className="hidden h-4 w-4 text-zinc-300 sm:block" />}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
