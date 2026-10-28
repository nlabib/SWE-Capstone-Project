import { QUALITY_TIER_RANK, type ConferenceFormat, type ConferenceStatus, type PublicationType, type QualityTier } from "./domain";

// Advanced catalog search (SDS v3 section 4.12, FR-27). The catalog is small
// (hundreds of conferences), so pages load it once and filter here, which
// keeps the rules in one tested place.

/** Deadline types that count as "submission deadlines" for the filter. */
export const SUBMISSION_DEADLINE_TYPES = ["call_for_papers", "abstract_submission", "full_paper_submission"];

export interface SearchEdition {
  id: string;
  year: number;
  startDate: string | null;
  endDate: string | null;
  city: string | null;
  country: string | null;
  format: ConferenceFormat | null;
  indexing: string[];
  indexingVerified: boolean;
  publicationType: PublicationType | null;
  eligibility: string[];
  supportAvailable: boolean | null;
  /** Lowest registration fee in USD across categories (or the edition's registration cost). */
  minFee: number | null;
  deadlines: { type: string; date: string }[];
}

export interface SearchConference {
  id: string;
  name: string;
  acronym: string | null;
  description: string | null;
  keywords: string[];
  themeIds: string[];
  centers: string[];
  status: ConferenceStatus;
  qualityTier: QualityTier | null;
  editions: SearchEdition[];
}

export interface CatalogSearch {
  q?: string;
  theme?: string;
  center?: string;
  status?: ConferenceStatus;
  includeBlacklisted?: boolean;
  minTier?: QualityTier;
  deadlineFrom?: string;
  deadlineTo?: string;
  dateFrom?: string;
  dateTo?: string;
  location?: string;
  onlineOnly?: boolean;
  maxFee?: number;
  indexing?: string;
  eligibility?: string;
  publicationType?: PublicationType;
  fundedOnly?: boolean;
}

/** Parse ?query params into a search, ignoring anything malformed. */
export function parseSearch(params: Record<string, string | string[] | undefined>): CatalogSearch {
  const get = (k: string) => {
    const v = params[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    return s ? s : undefined;
  };
  const date = (k: string) => {
    const v = get(k);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  };
  const fee = Number(get("maxFee"));
  return {
    q: get("q"),
    theme: get("theme"),
    center: get("center"),
    status: get("status") as ConferenceStatus | undefined,
    includeBlacklisted: get("blacklisted") === "1",
    minTier: get("tier") as QualityTier | undefined,
    deadlineFrom: date("deadlineFrom"),
    deadlineTo: date("deadlineTo"),
    dateFrom: date("dateFrom"),
    dateTo: date("dateTo"),
    location: get("location"),
    onlineOnly: get("online") === "1",
    maxFee: Number.isFinite(fee) && fee > 0 ? fee : undefined,
    indexing: get("indexing"),
    eligibility: get("eligibility"),
    publicationType: get("pubType") as PublicationType | undefined,
    fundedOnly: get("funded") === "1",
  };
}

/** True when any edition-level filter is set. */
export function hasEditionFilters(s: CatalogSearch) {
  return !!(
    s.deadlineFrom || s.deadlineTo || s.dateFrom || s.dateTo || s.location || s.onlineOnly ||
    s.maxFee != null || s.indexing || s.eligibility || s.publicationType || s.fundedOnly
  );
}

export function editionMatches(e: SearchEdition, s: CatalogSearch): boolean {
  if (s.deadlineFrom || s.deadlineTo) {
    const ok = e.deadlines.some(
      (d) =>
        SUBMISSION_DEADLINE_TYPES.includes(d.type) &&
        (!s.deadlineFrom || d.date >= s.deadlineFrom) &&
        (!s.deadlineTo || d.date <= s.deadlineTo),
    );
    if (!ok) return false;
  }
  if (s.dateFrom && (!e.startDate || (e.endDate ?? e.startDate) < s.dateFrom)) return false;
  if (s.dateTo && (!e.startDate || e.startDate > s.dateTo)) return false;
  if (s.location) {
    const needle = s.location.toLowerCase();
    if (![e.city, e.country].some((v) => v?.toLowerCase().includes(needle))) return false;
  }
  if (s.onlineOnly && e.format !== "virtual" && e.format !== "hybrid") return false;
  if (s.maxFee != null && (e.minFee == null || e.minFee > s.maxFee)) return false;
  if (s.indexing && !e.indexing.includes(s.indexing)) return false;
  if (s.eligibility && !e.eligibility.includes(s.eligibility)) return false;
  if (s.publicationType && e.publicationType !== s.publicationType) return false;
  if (s.fundedOnly && e.supportAvailable !== true) return false;
  return true;
}

// Catalog sorting (SCRUM-99). The sort lives in the URL next to the filters
// (?sort=fee&dir=desc) so a sorted, filtered list can be bookmarked or shared.

export type CatalogSortKey = "name" | "date" | "fee" | "status";
export type SortDir = "asc" | "desc";
export interface CatalogSort {
  key: CatalogSortKey;
  dir: SortDir;
}

export const DEFAULT_SORT: CatalogSort = { key: "name", dir: "asc" };
const SORT_KEYS: CatalogSortKey[] = ["name", "date", "fee", "status"];

/** Lifecycle order, so "Proposed" sorts first and "Blacklisted" last. */
const STATUS_ORDER: Record<ConferenceStatus, number> = {
  proposed: 0,
  verified: 1,
  approved: 2,
  completed: 3,
  blacklisted: 4,
};

/** Read ?sort and ?dir, falling back to name A–Z for anything unknown. */
export function parseSort(params: Record<string, string | string[] | undefined>): CatalogSort {
  const one = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const key = one("sort") as CatalogSortKey | undefined;
  if (!key || !SORT_KEYS.includes(key)) return DEFAULT_SORT;
  return { key, dir: one("dir") === "desc" ? "desc" : "asc" };
}

export function isDefaultSort(s: CatalogSort) {
  return s.key === DEFAULT_SORT.key && s.dir === DEFAULT_SORT.dir;
}

/** The sort a header link should apply: the same column again flips direction. */
export function nextSort(current: CatalogSort, key: CatalogSortKey): CatalogSort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: "asc" };
}

interface SortableRow {
  c: { name: string; status: ConferenceStatus };
  edition: { year: number; startDate: string | null; minFee: number | null } | null;
}

/** An edition with a year but no dates yet sorts after the dated ones in that year. */
function dateKey(e: SortableRow["edition"]): string | null {
  if (!e) return null;
  return e.startDate ?? `${e.year}-~`;
}

/**
 * Sort catalog rows. Rows with no value for the column (no edition, no fee)
 * always go last whichever way the column is sorted; ties fall back to name.
 */
export function sortResults<R extends SortableRow>(rows: R[], sort: CatalogSort): R[] {
  const byName = (a: R, b: R) => a.c.name.localeCompare(b.c.name, undefined, { sensitivity: "base" });
  const value = (r: R): string | number | null => {
    switch (sort.key) {
      case "date":
        return dateKey(r.edition);
      case "fee":
        return r.edition?.minFee ?? null;
      case "status":
        return STATUS_ORDER[r.c.status];
      default:
        return null;
    }
  };
  const sign = sort.dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (sort.key === "name") return sign * byName(a, b);
    const va = value(a);
    const vb = value(b);
    if (va == null || vb == null) {
      if (va == null && vb == null) return byName(a, b);
      return va == null ? 1 : -1;
    }
    // Plain < > on purpose: ISO dates sort correctly by code point, and so
    // does the "~" marker for undated editions, which localeCompare would not.
    const cmp = va < vb ? -1 : va > vb ? 1 : 0;
    return cmp !== 0 ? sign * cmp : byName(a, b);
  });
}

/**
 * Whether a conference passes the search, and which edition matched the
 * edition-level filters (the latest matching one).
 */
export function matchConference<E extends SearchEdition>(
  c: SearchConference & { editions: E[] },
  s: CatalogSearch,
): { match: boolean; edition: E | null } {
  const no = { match: false, edition: null };
  if (c.status === "blacklisted" && !s.includeBlacklisted && s.status !== "blacklisted") return no;
  if (s.status && c.status !== s.status) return no;
  if (s.q) {
    const term = s.q.toLowerCase();
    const hay = [c.name, c.acronym, c.description, ...c.keywords].filter(Boolean).join(" ").toLowerCase();
    if (!hay.includes(term)) return no;
  }
  if (s.theme && !c.themeIds.includes(s.theme)) return no;
  if (s.center && !c.centers.includes(s.center)) return no;
  if (s.minTier && (c.qualityTier == null || QUALITY_TIER_RANK[c.qualityTier] < QUALITY_TIER_RANK[s.minTier])) return no;

  const latest = [...c.editions].sort((a, b) => b.year - a.year);
  if (!hasEditionFilters(s)) return { match: true, edition: latest[0] ?? null };
  const hit = latest.find((e) => editionMatches(e, s));
  return hit ? { match: true, edition: hit } : no;
}
