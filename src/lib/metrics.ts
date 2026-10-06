import type { MemberType, PaperStatus, ParticipationStatus } from "./domain";
import { daysUntil } from "./domain";

// The sponsor's measurement metrics (SDS v3 section 4.16 and Appendix G,
// FR-40). Pure: the metrics page loads the rows and this turns them into
// numbers. A metric with no inputs is null ("no data yet"), never zero.

export const UPCOMING_DAYS = 90;
export const DEADLINE_WINDOWS = [7, 15, 30] as const;

export const SUBMITTED_STATUSES: PaperStatus[] = ["submitted", "accepted", "rejected", "presented", "published", "indexed"];

/** Submitted at some point: a later status, or a recorded submission date (so a withdrawal keeps the count). */
export function wasSubmitted(p: { status: PaperStatus; submittedOn?: string | null }) {
  return SUBMITTED_STATUSES.includes(p.status) || !!p.submittedOn;
}
export const ACCEPTED_STATUSES: PaperStatus[] = ["accepted", "presented", "published", "indexed"];
export const PUBLISHED_STATUSES: PaperStatus[] = ["published", "indexed"];
export const SPENDING_STATUSES = ["approved", "attended"];
export const PARTICIPATING: ParticipationStatus[] = ["approved", "attended"];

/** Research benefit score weights (Appendix G); defaults pending sponsor confirmation. */
export const BENEFIT_WEIGHTS = { accepted: 1, indexed: 2, opportunity: 1 } as const;

export interface MetricsInput {
  editions: { id: string; label: string; year: number; startDate: string | null; blacklisted: boolean; centers: string[] }[];
  deadlines: { dueDate: string; centers: string[] }[];
  papers: {
    id: string;
    editionId: string;
    year: number;
    status: PaperStatus;
    submittedOn?: string | null;
    area: string | null;
    centers: string[];
  }[];
  planning: {
    editionId: string;
    year: number;
    center: string;
    statusCode: string;
    estimatedUsd: number | null;
    actualUsd: number | null;
    fundingSourceId: string | null;
  }[];
  fundingSources: { id: string; name: string; limit: number | null }[];
  participation: {
    personId: string;
    editionId: string;
    year: number;
    center: string;
    memberType: MemberType;
    status: ParticipationStatus;
  }[];
  jointActivities: { editionId: string | null; year: number | null; status: string; centers: string[] }[];
  outcomes: {
    editionId: string;
    year: number;
    center: string | null;
    researchLeads: boolean;
    partnerships: boolean;
    studentOpportunities: boolean;
  }[];
}

export interface MetricsFilter {
  year?: number;
  center?: string;
  today?: Date;
}

export type Count = { key: string; count: number };

function tally(keys: string[]): Count[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

const ratio = (a: number | null, b: number) => (a == null || b === 0 ? null : Math.round((a / b) * 100) / 100);

/** What a planning record cost: the actual total once recorded, else the net estimate. */
export function spend(p: { actualUsd: number | null; estimatedUsd: number | null }) {
  return p.actualUsd ?? p.estimatedUsd ?? 0;
}

export function computeMetrics(input: MetricsInput, filter: MetricsFilter = {}) {
  const today = filter.today ?? new Date();
  const inYear = (y: number | null) => filter.year == null || y === filter.year;
  const inCenter = (centers: (string | null)[]) => !filter.center || centers.includes(filter.center);

  // Upcoming conferences and deadlines look forward from today, by center.
  const upcoming = input.editions
    .filter((e) => !e.blacklisted && e.startDate && inCenter(e.centers))
    .map((e) => ({ ...e, days: daysUntil(e.startDate!, today) }))
    .filter((e) => e.days >= 0 && e.days <= UPCOMING_DAYS)
    .sort((a, b) => a.days - b.days);
  const deadlines = input.deadlines.filter((d) => inCenter(d.centers)).map((d) => daysUntil(d.dueDate, today));
  const deadlinesWithin = Object.fromEntries(
    DEADLINE_WINDOWS.map((w) => [w, deadlines.filter((n) => n >= 0 && n <= w).length]),
  ) as Record<(typeof DEADLINE_WINDOWS)[number], number>;

  const papers = input.papers.filter((p) => inYear(p.year) && inCenter(p.centers));
  const submitted = papers.filter(wasSubmitted);
  const accepted = papers.filter((p) => ACCEPTED_STATUSES.includes(p.status));
  const indexed = papers.filter((p) => p.status === "indexed");
  const published = papers.filter((p) => PUBLISHED_STATUSES.includes(p.status));

  // Acceptance rate per center: accepted / (accepted + rejected).
  const allCenters = [...new Set(input.papers.flatMap((p) => p.centers))].sort();
  const acceptanceByCenter = allCenters
    .filter((c) => !filter.center || c === filter.center)
    .map((center) => {
      const mine = input.papers.filter((p) => inYear(p.year) && p.centers.includes(center));
      const acc = mine.filter((p) => ACCEPTED_STATUSES.includes(p.status)).length;
      const rej = mine.filter((p) => p.status === "rejected").length;
      return { center, accepted: acc, rejected: rej, rate: acc + rej === 0 ? null : acc / (acc + rej) };
    });

  const spending = input.planning.filter(
    (p) => inYear(p.year) && inCenter([p.center]) && SPENDING_STATUSES.includes(p.statusCode),
  );
  const expenditure = spending.length ? Math.round(spending.reduce((s, p) => s + spend(p), 0) * 100) / 100 : null;
  const actualRecorded = spending.filter((p) => p.actualUsd != null).length;

  const fundingUtilization = input.fundingSources.map((f) => {
    const used = input.planning
      .filter(
        (p) => p.fundingSourceId === f.id && inYear(p.year) && inCenter([p.center]) && SPENDING_STATUSES.includes(p.statusCode),
      )
      .reduce((s, p) => s + spend(p), 0);
    return { id: f.id, name: f.name, used, limit: f.limit, pct: f.limit ? used / f.limit : null };
  });

  // Faculty and student participation: distinct people.
  const going = input.participation.filter(
    (p) => inYear(p.year) && inCenter([p.center]) && PARTICIPATING.includes(p.status),
  );
  const people = (type: MemberType, center?: string) =>
    new Set(going.filter((p) => p.memberType === type && (!center || p.center === center)).map((p) => p.personId)).size;
  const participationCenters = [...new Set(going.map((p) => p.center))].sort();
  const participation = {
    faculty: people("faculty"),
    student: people("student"),
    staff: people("staff"),
    byCenter: participationCenters.map((c) => ({ center: c, faculty: people("faculty", c), student: people("student", c) })),
  };

  // Joint activity: recorded activities + joint papers + editions both centers attend.
  const activities = input.jointActivities.filter(
    (a) => a.status !== "cancelled" && inYear(a.year) && inCenter(a.centers),
  ).length;
  const jointPapers = papers.filter((p) => p.centers.length >= 2).length;
  const sharedEditions = [...new Set(going.map((p) => p.editionId))].filter(
    (id) => new Set(
        input.participation
          .filter((p) => p.editionId === id && inYear(p.year) && PARTICIPATING.includes(p.status))
          .map((p) => p.center),
      ).size >= 2,
  ).length;

  // Research benefit per edition.
  const benefit = input.editions
    .map((e) => {
      const ep = papers.filter((p) => p.editionId === e.id);
      const acc = ep.filter((p) => ACCEPTED_STATUSES.includes(p.status)).length;
      const idx = ep.filter((p) => p.status === "indexed").length;
      const opp = input.outcomes
        .filter((o) => o.editionId === e.id && inYear(o.year) && inCenter([o.center]))
        .reduce((s, o) => s + Number(o.researchLeads) + Number(o.partnerships) + Number(o.studentOpportunities), 0);
      const score = acc * BENEFIT_WEIGHTS.accepted + idx * BENEFIT_WEIGHTS.indexed + opp * BENEFIT_WEIGHTS.opportunity;
      const costRows = spending.filter((p) => p.editionId === e.id);
      const cost = costRows.length ? costRows.reduce((s, p) => s + spend(p), 0) : null;
      return { editionId: e.id, label: e.label, accepted: acc, indexed: idx, opportunities: opp, score, cost, costPerPoint: ratio(cost, score) };
    })
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score || (a.costPerPoint ?? Infinity) - (b.costPerPoint ?? Infinity))
    .slice(0, 5);

  return {
    upcoming,
    deadlinesWithin,
    papersSubmitted: submitted.length,
    papersAccepted: accepted.length,
    papersIndexed: indexed.length,
    acceptanceByCenter,
    expenditure,
    actualRecorded,
    spendingRecords: spending.length,
    fundingUtilization,
    publicationsByCenter: tally(published.flatMap((p) => p.centers)),
    publicationsByArea: tally(published.map((p) => p.area ?? "Unassigned")),
    participation,
    joint: { activities, jointPapers, sharedEditions, total: activities + jointPapers + sharedEditions },
    costPerAcceptedPaper: ratio(expenditure, accepted.length),
    costPerIndexedPublication: ratio(expenditure, indexed.length),
    topBenefit: benefit,
  };
}

export type Metrics = ReturnType<typeof computeMetrics>;

export interface MetricRow {
  group: "Functionality" | "Tracking" | "Joint planning";
  label: string;
  value: string;
  formula: string;
}

const money = (n: number | null) => (n == null ? "No data yet" : `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`);
const pct = (n: number | null) => (n == null ? "No data yet" : `${Math.round(n * 100)}%`);

/** The headline metrics as rows, for the dashboard table and the CSV export. */
export function metricRows(m: Metrics): MetricRow[] {
  const rows: MetricRow[] = [
    { group: "Functionality", label: `Upcoming conferences (next ${UPCOMING_DAYS} days)`, value: String(m.upcoming.length), formula: "Editions starting within the window, blacklisted excluded" },
    ...DEADLINE_WINDOWS.map((w) => ({
      group: "Functionality" as const,
      label: `Deadlines within ${w} days`,
      value: String(m.deadlinesWithin[w]),
      formula: "Recorded deadlines due between today and the window",
    })),
    { group: "Tracking", label: "Papers submitted", value: String(m.papersSubmitted), formula: "Papers at submitted or any later status" },
    { group: "Tracking", label: "Papers accepted", value: String(m.papersAccepted), formula: "Accepted, presented, published or indexed" },
    { group: "Tracking", label: "Indexed publications", value: String(m.papersIndexed), formula: "Papers with status indexed" },
    ...m.acceptanceByCenter.map((a) => ({
      group: "Tracking" as const,
      label: `Acceptance rate, ${a.center}`,
      value: pct(a.rate),
      formula: `Accepted / (accepted + rejected) = ${a.accepted} / ${a.accepted + a.rejected}`,
    })),
    { group: "Tracking", label: "Conference expenditure", value: money(m.expenditure), formula: `Approved and attended plans: actual total, else net estimate (${m.actualRecorded} of ${m.spendingRecords} have actuals)` },
    { group: "Tracking", label: "Cost per accepted paper", value: money(m.costPerAcceptedPaper), formula: "Expenditure / papers accepted" },
    { group: "Tracking", label: "Cost per indexed publication", value: money(m.costPerIndexedPublication), formula: "Expenditure / indexed publications" },
    ...m.fundingUtilization.map((f) => ({
      group: "Tracking" as const,
      label: `Funding used, ${f.name}`,
      value: f.limit ? `${money(f.used)} of ${money(f.limit)} (${pct(f.pct)})` : money(f.used),
      formula: "Spend on plans charged to this source / its limit",
    })),
    { group: "Tracking", label: "Faculty participating", value: String(m.participation.faculty), formula: "Distinct faculty with approved or attended requests" },
    { group: "Tracking", label: "Students participating", value: String(m.participation.student), formula: "Distinct students with approved or attended requests" },
    { group: "Joint planning", label: "Joint activity count", value: String(m.joint.total), formula: `Activities (${m.joint.activities}) + joint papers (${m.joint.jointPapers}) + editions both centers attend (${m.joint.sharedEditions})` },
  ];
  return rows;
}
