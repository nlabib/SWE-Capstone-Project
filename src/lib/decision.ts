import type { Rating } from "./domain";

// Decision-support summary for one conference (FR-11, SCRUM-49): the edition
// a center is deciding on, with fit, cost, deadlines, planning status and
// what happened at earlier editions, on one screen. Pure so it can be tested.

export interface DecisionEdition {
  id: string;
  year: number;
  start_date: string | null;
  estimated_total_cost: number | null;
  registration_cost: number | null;
}

/**
 * The edition to decide on: the next one that hasn't started, else the newest
 * one without dates from this year on, else the newest on record.
 */
export function focusEdition<E extends DecisionEdition>(editions: E[], today: string): E | null {
  const upcoming = editions
    .filter((e) => e.start_date != null && e.start_date >= today)
    .sort((a, b) => a.start_date!.localeCompare(b.start_date!));
  if (upcoming[0]) return upcoming[0];
  const thisYear = Number(today.slice(0, 4));
  const undated = editions.filter((e) => e.start_date == null && e.year >= thisYear).sort((a, b) => a.year - b.year);
  if (undated[0]) return undated[0];
  return [...editions].sort((a, b) => b.year - a.year)[0] ?? null;
}

const SCORE: Record<Exclude<Rating, "not_rated">, number> = { low: 1, medium: 2, high: 3 };

export interface CriterionScore {
  name?: string;
  weight?: number | null;
  score?: string;
}

export interface Fit {
  rated: number;
  total: number;
  high: number;
  medium: number;
  low: number;
  /** 0–100 weighted score, only when every rated criterion has a sponsor weight. */
  weighted: number | null;
  /** Overall level: the rating nearest the (weighted, else plain) average. */
  level: Exclude<Rating, "not_rated"> | null;
}

/** Summarize one center's rating snapshot. */
export function fitOf(snapshot: unknown): Fit {
  const rows = (Array.isArray(snapshot) ? snapshot : []) as CriterionScore[];
  const rated = rows.filter((r): r is CriterionScore & { score: keyof typeof SCORE } => !!r.score && r.score in SCORE);
  const count = (s: keyof typeof SCORE) => rated.filter((r) => r.score === s).length;
  const weighted =
    rated.length > 0 && rated.every((r) => typeof r.weight === "number" && r.weight > 0)
      ? Math.round(
          (rated.reduce((sum, r) => sum + (r.weight as number) * (SCORE[r.score] - 1), 0) /
            rated.reduce((sum, r) => sum + (r.weight as number) * 2, 0)) *
            100,
        )
      : null;
  const average = rated.length ? rated.reduce((sum, r) => sum + SCORE[r.score], 0) / rated.length : null;
  const scale = weighted != null ? 1 + (weighted / 100) * 2 : average;
  const level = scale == null ? null : scale >= 2.5 ? "high" : scale >= 1.5 ? "medium" : "low";
  return { rated: rated.length, total: rows.length, high: count("high"), medium: count("medium"), low: count("low"), weighted, level };
}

/** Each center's most recent evaluation of the edition. */
export function latestEvaluations<T extends { center: string | null; evaluated_at: string }>(rows: T[]): T[] {
  const byCenter = new Map<string, T>();
  for (const r of rows) {
    const key = r.center ?? "";
    const prev = byCenter.get(key);
    if (!prev || r.evaluated_at > prev.evaluated_at) byCenter.set(key, r);
  }
  return [...byCenter.values()].sort((a, b) => (a.center ?? "").localeCompare(b.center ?? ""));
}

export type CostSource = "planning" | "edition" | "fee";

/** Best-known cost per attendee: a planning estimate, the edition's estimate, then the lowest USD fee. */
export function bestCost(
  edition: DecisionEdition,
  planningTotals: (number | null)[],
  fees: { amount: number; currency: string }[],
): { amount: number; source: CostSource } | null {
  const planned = planningTotals.filter((v): v is number => v != null && v > 0);
  if (planned.length) return { amount: Math.min(...planned), source: "planning" };
  if (edition.estimated_total_cost != null) return { amount: edition.estimated_total_cost, source: "edition" };
  const usd = fees.filter((f) => f.currency === "USD").map((f) => f.amount);
  if (usd.length) return { amount: Math.min(...usd), source: "fee" };
  if (edition.registration_cost != null) return { amount: edition.registration_cost, source: "fee" };
  return null;
}

/** Earlier editions someone went to, by planning status or an outcome report. */
export function priorAttendance(
  editions: DecisionEdition[],
  focus: DecisionEdition,
  planning: { edition_id: string; status: string | null; center: string | null }[],
  outcomes: { edition_id: string; center: string | null }[],
): { year: number; centers: string[] }[] {
  return editions
    .filter((e) => e.year < focus.year)
    .map((e) => {
      const centers = new Set<string>();
      for (const p of planning) if (p.edition_id === e.id && p.status === "attended") centers.add(p.center ?? "CCSE");
      for (const o of outcomes) if (o.edition_id === e.id) centers.add(o.center ?? "CCSE");
      return { year: e.year, centers: [...centers].sort() };
    })
    .filter((a) => a.centers.length > 0)
    .sort((a, b) => b.year - a.year);
}
