import { QUALITY_TIER_RANK, type QualityTier } from "./domain";

// Sponsor cost formula and the "lowest-cost conference that still satisfies
// academic requirements" comparison (SDS v3 section 4.7, FR-32, FR-35).

export interface CostParts {
  registration?: number | null;
  travel?: number | null;
  accommodation?: number | null;
  visa?: number | null;
  localTransport?: number | null;
  publication?: number | null;
  other?: number | null;
  discount?: number | null;
  funding?: number | null;
}

/**
 * Total Cost = Registration + Travel + Accommodation + Visa + Local Transport
 * + Publication Charges - Funding or Discount, never below zero. Mirrors the
 * estimated_total column on planning_records.
 */
export function totalCost(p: CostParts): number {
  const n = (v: number | null | undefined) => v ?? 0;
  const gross =
    n(p.registration) + n(p.travel) + n(p.accommodation) + n(p.visa) + n(p.localTransport) + n(p.publication) + n(p.other);
  return Math.max(0, Math.round((gross - n(p.discount) - n(p.funding)) * 100) / 100);
}

export interface CostOption {
  editionId: string;
  conferenceId: string;
  label: string;
  startDate: string | null;
  blacklisted: boolean;
  themeIds: string[];
  qualityTier: QualityTier | null;
  indexing: string[];
  indexingVerified: boolean;
  eligibility: string[];
  /** Best available cost in USD: a planning estimate, else the edition's estimate, else the lowest fee. */
  costUsd: number | null;
  costSource: "planning" | "edition" | "fee" | null;
}

export interface Requirements {
  theme?: string;
  minTier?: QualityTier;
  indexing?: string;
  verifiedIndexingOnly?: boolean;
  eligibility?: string;
  /** Only editions starting on or after this date (YYYY-MM-DD). */
  from?: string;
}

export function meetsRequirements(o: CostOption, r: Requirements): boolean {
  if (o.blacklisted) return false;
  if (r.theme && !o.themeIds.includes(r.theme)) return false;
  if (r.minTier && (o.qualityTier == null || QUALITY_TIER_RANK[o.qualityTier] < QUALITY_TIER_RANK[r.minTier])) return false;
  if (r.indexing && !o.indexing.includes(r.indexing)) return false;
  if (r.verifiedIndexingOnly && (o.indexing.length === 0 || !o.indexingVerified)) return false;
  if (r.eligibility && !o.eligibility.includes(r.eligibility)) return false;
  if (r.from && (!o.startDate || o.startDate < r.from)) return false;
  return true;
}

/** Qualifying editions cheapest first; ones without a cost go last. */
export function compareCosts(options: CostOption[], r: Requirements) {
  const qualifying = options.filter((o) => meetsRequirements(o, r));
  const priced = qualifying.filter((o) => o.costUsd != null).sort((a, b) => a.costUsd! - b.costUsd!);
  const unpriced = qualifying.filter((o) => o.costUsd == null);
  return { cheapest: priced[0] ?? null, priced, unpriced };
}
