// Budget summary by center and period (SDS 4.7, SCRUM-52). Planning, not
// accounting: estimates in USD, with actuals where a trip is done.

export type BudgetRecord = {
  center: string;
  period: string | null;
  year: number;
  statusCode: string;
  attendees: number | null;
  totalUsd: number | null;
  actualUsd: number | null;
};

export type BudgetRow = {
  center: string;
  period: string;
  records: number;
  attendees: number;
  estimatedUsd: number;
  actualUsd: number;
  /** Actuals where recorded, otherwise the estimate. */
  expectedUsd: number;
};

/** Records with no budget period fall under their edition's year. */
export function periodOf(r: Pick<BudgetRecord, "period" | "year">): string {
  return r.period?.trim() || `${r.year} (edition year)`;
}

export function budgetSummary(records: BudgetRecord[]): { rows: BudgetRow[]; byCenter: BudgetRow[]; total: BudgetRow } {
  const groups = new Map<string, BudgetRow>();
  const blank = (center: string, period: string): BudgetRow => ({
    center,
    period,
    records: 0,
    attendees: 0,
    estimatedUsd: 0,
    actualUsd: 0,
    expectedUsd: 0,
  });
  const addTo = (row: BudgetRow, r: BudgetRecord) => {
    row.records += 1;
    row.attendees += r.attendees ?? 0;
    row.estimatedUsd += r.totalUsd ?? 0;
    row.actualUsd += r.actualUsd ?? 0;
    row.expectedUsd += r.actualUsd ?? r.totalUsd ?? 0;
  };
  const centers = new Map<string, BudgetRow>();
  const total = blank("All centers", "All periods");
  for (const r of records) {
    if (r.statusCode === "not_attending") continue;
    const period = periodOf(r);
    const key = `${r.center}\u0000${period}`;
    if (!groups.has(key)) groups.set(key, blank(r.center, period));
    addTo(groups.get(key)!, r);
    if (!centers.has(r.center)) centers.set(r.center, blank(r.center, "All periods"));
    addTo(centers.get(r.center)!, r);
    addTo(total, r);
  }
  const round = (row: BudgetRow) => ({
    ...row,
    estimatedUsd: Math.round(row.estimatedUsd * 100) / 100,
    actualUsd: Math.round(row.actualUsd * 100) / 100,
    expectedUsd: Math.round(row.expectedUsd * 100) / 100,
  });
  const rows = [...groups.values()]
    .sort((a, b) => b.period.localeCompare(a.period) || a.center.localeCompare(b.center))
    .map(round);
  const byCenter = [...centers.values()].sort((a, b) => a.center.localeCompare(b.center)).map(round);
  return { rows, byCenter, total: round(total) };
}
