import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Notice, Stat } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { listCenters, loadMetricsInput } from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/domain";
import { BENEFIT_WEIGHTS, computeMetrics, metricRows, UPCOMING_DAYS, type Count } from "@/lib/metrics";
import { metricsFilter } from "./filters";

export const metadata: Metadata = { title: "Metrics" };

function Bars({ items, empty }: { items: Count[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.count));
  return (
    <ul className="space-y-2 text-sm">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-2">
          <span className="truncate" title={i.key}>
            {i.key}
          </span>
          <span className="h-2.5 rounded-full bg-zinc-100">
            <span className="block h-2.5 rounded-full bg-blue-600" style={{ width: `${(i.count / max) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums">{i.count}</span>
        </li>
      ))}
    </ul>
  );
}

// The sponsor's measurement metrics (SDS v3 4.16, Appendix G, FR-40).
export default async function MetricsPage({ searchParams }: PageProps<"/metrics">) {
  await connection(); // windows count from today
  await requireUser();
  const params = await searchParams;
  const filter = metricsFilter((k) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  });
  const [input, centers] = await Promise.all([loadMetricsInput(), listCenters()]);
  const m = computeMetrics(input, filter);
  const rows = metricRows(m);
  const thisYear = filter.today.getFullYear();
  const years = [...new Set([thisYear, thisYear + 1, ...input.editions.map((e) => e.year)])].sort((a, b) => b - a);
  const query = new URLSearchParams({ year: String(filter.year ?? "all"), ...(filter.center ? { center: filter.center } : {}) });

  return (
    <>
      <PageHeader
        title="Metrics"
        description="Functionality, tracking and joint planning measures from the sponsor's business justification. Every number shows how it is calculated."
        actions={
          <ButtonLink href={`/metrics/export?${query}`}>
            <Icon name="download" />
            Export CSV
          </ButtonLink>
        }
      />

      <form action="/metrics" className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          name="year"
          aria-label="Year"
          defaultValue={String(filter.year ?? "all")}
          options={[{ value: "all", label: "All years" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
          className="w-36"
        />
        <Select
          name="center"
          aria-label="Center"
          defaultValue={filter.center ?? ""}
          placeholder="Both centers"
          options={centers.map((c) => ({ value: c.code, label: c.code }))}
          className="w-40"
        />
        <Button type="submit">Apply</Button>
      </form>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={`Conferences in ${UPCOMING_DAYS} days`} value={m.upcoming.length} icon="calendar" href="/catalog" />
        <Stat label="Deadlines in 7 days" value={m.deadlinesWithin[7]} icon="clock" href="/deadlines" highlight={m.deadlinesWithin[7] > 0} />
        <Stat label="Papers accepted" value={m.papersAccepted} note={`${m.papersSubmitted} submitted`} icon="checkCircle" href="/papers" />
        <Stat label="Joint activity" value={m.joint.total} icon="users" href="/joint" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="All metrics" description={`${filter.year ?? "All years"} · ${filter.center ?? "Both centers"}`}>
          <Table head={["Metric", "Value", "How it's calculated"]} minWidth={520}>
            {rows.map((r) => (
              <tr key={r.label}>
                <Td>
                  <span className="font-medium">{r.label}</span>
                  <span className="block text-xs text-muted">{r.group}</span>
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{r.value}</Td>
                <Td className="min-w-48 text-xs text-muted">{r.formula}</Td>
              </tr>
            ))}
          </Table>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card title="Publications by center">
            <Bars items={m.publicationsByCenter} empty="No published papers yet." />
          </Card>
          <Card title="Publications by research area">
            <Bars items={m.publicationsByArea} empty="No published papers yet." />
          </Card>
          <Card title="Participation by center">
            {m.participation.byCenter.length === 0 ? (
              <p className="text-sm text-muted">No approved participation yet.</p>
            ) : (
              <Table head={["Center", "Faculty", "Students"]}>
                {m.participation.byCenter.map((c) => (
                  <tr key={c.center}>
                    <Td>{c.center}</Td>
                    <Td className="tabular-nums">{c.faculty}</Td>
                    <Td className="tabular-nums">{c.student}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        <Card title="Greatest research benefit" description="Highest benefit score, then lowest cost per point.">
          {m.topBenefit.length === 0 ? (
            <EmptyState icon="sparkles" title="No benefit recorded yet" compact>
              Scores come from accepted and indexed papers and from outcome reports.
            </EmptyState>
          ) : (
            <Table head={["Edition", "Score", "Cost", "Cost per point"]}>
              {m.topBenefit.map((b) => (
                <tr key={b.editionId}>
                  <Td>
                    {b.label}
                    <span className="block text-xs text-muted">
                      {b.accepted} accepted, {b.indexed} indexed, {b.opportunities} opportunities
                    </span>
                  </Td>
                  <Td className="tabular-nums">{b.score}</Td>
                  <Td className="tabular-nums">{formatMoney(b.cost)}</Td>
                  <Td className="tabular-nums">{formatMoney(b.costPerPoint)}</Td>
                </tr>
              ))}
            </Table>
          )}
          <div className="mt-3">
            <Notice>
              Score = accepted × {BENEFIT_WEIGHTS.accepted} + indexed × {BENEFIT_WEIGHTS.indexed} + opportunities ×{" "}
              {BENEFIT_WEIGHTS.opportunity}. The weights are a default until the sponsor confirms them.
            </Notice>
          </div>
        </Card>

        <Card title="Coming up" description={`Conferences starting in the next ${UPCOMING_DAYS} days.`}>
          {m.upcoming.length === 0 ? (
            <EmptyState icon="calendar" title="Nothing in the window" compact />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {m.upcoming.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>{e.label}</span>
                  <span className="text-muted">
                    {formatDate(e.startDate)} · in {e.days} day{e.days === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">
            The year filter doesn&apos;t apply to upcoming conferences or deadline counts. See the{" "}
            <Link href="/deadlines" className="text-blue-700 hover:underline">
              deadlines
            </Link>{" "}
            page for dates.
          </p>
        </Card>
      </div>
    </>
  );
}
