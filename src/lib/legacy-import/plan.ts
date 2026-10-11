// Turns legacy spreadsheet rows into a list of database writes (SCRUM-29).
//
// planImport is pure: it takes the parsed sheet plus a snapshot of what the
// catalog already holds and returns the writes it would make and a per-row log.
// The dry run shows that log; the import applies the same writes. Rules:
//
// - Conference identity (name, acronym, organizer, website, centers, themes)
//   is split from year-specific data (dates, place, costs, deadlines), which
//   goes on a Conference Edition for that year. Rows for the same conference
//   in different years share one conference.
// - Re-running is safe. Existing records are matched by name or acronym, and
//   only empty fields are filled. A value that differs from the catalog is
//   kept as the catalog has it and logged for review.
// - Nothing is guessed. Values that can't be used go to the record's notes
//   and are logged. Rows with no name, impossible dates or a year that
//   contradicts the dates are rejected.
// - New editions are marked needs_verification, and new sources and deadlines
//   unverified, because the legacy list isn't an official source.

import { fieldTarget, mapColumns, type ColumnMap, type Field } from "./columns.ts";
import {
  clean,
  domainOf,
  isTbd,
  normalizedName,
  parseDate,
  parseDateRange,
  parseFormat,
  parseLocation,
  parseMoney,
  parseUrl,
  parseYear,
  splitList,
  splitName,
  type Format,
} from "./normalize.ts";
import type { Table } from "./read-table.ts";

// --- inputs ----------------------------------------------------------------

export type ConferenceRow = {
  id: string;
  name: string;
  acronym: string | null;
  organizer: string | null;
  official_website: string | null;
  official_domain: string | null;
  description: string | null;
  audience: string | null;
  orientation: string | null;
  notes: string | null;
};

export type EditionRow = {
  id: string;
  conference_id: string;
  year: number;
  start_date: string | null;
  end_date: string | null;
  venue: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  format: Format | null;
  edition_url: string | null;
  registration_cost: number | null;
  estimated_travel_cost: number | null;
  estimated_lodging_cost: number | null;
  estimated_total_cost: number | null;
  notes: string | null;
};

/** What the catalog holds right now. Load it fresh for every dry run and import. */
export type Snapshot = {
  centers: { id: string; code: string; name: string }[];
  themes: { id: string; name: string }[];
  deadlineTypes: { code: string; label: string }[];
  planningStatuses: { code: string; label: string }[];
  conferences: ConferenceRow[];
  editions: EditionRow[];
  conferenceThemes: { conference_id: string; theme_id: string }[];
  centerInterests: { conference_id: string; center_id: string }[];
  deadlines: { edition_id: string; deadline_type: string; due_date: string }[];
  sources: { conference_id: string | null; edition_id: string | null; url: string }[];
  planningRecords: { edition_id: string; center_id: string; status_code: string }[];
};

export type PlanOptions = {
  /** Shown in notes and source titles, e.g. the file name. */
  source: string;
  /** Edition year for rows that give no year or dates at all. */
  defaultYear?: number | null;
  newId?: () => string;
  /** YYYY-MM-DD; defaults to now. */
  today?: string;
  /** False when the importer can't write planning records (budget roles only); statuses are then skipped. */
  canPlan?: boolean;
};

// --- outputs ---------------------------------------------------------------

export type Level = "error" | "warning" | "info";
export type Issue = { level: Level; message: string };
export type Outcome = "new" | "updated" | "unchanged" | "rejected";

export type RowResult = {
  rowNumber: number;
  name: string | null;
  year: number | null;
  outcome: Outcome;
  issues: Issue[];
  changes: string[];
};

export type InsertTable =
  | "conferences"
  | "conference_themes"
  | "conference_center_interests"
  | "conference_editions"
  | "source_evidence"
  | "deadlines"
  | "planning_records";

export type Op =
  | { kind: "insert"; table: InsertTable; row: Record<string, string | number | boolean | null | object> }
  | { kind: "update"; table: "conferences" | "conference_editions"; id: string; set: Record<string, string | number | null> };

export type Summary = {
  rows: number;
  imported: number;
  unchanged: number;
  rejected: number;
  needsReview: number;
  conferencesCreated: number;
  conferencesUpdated: number;
  editionsCreated: number;
  editionsUpdated: number;
  deadlinesCreated: number;
  sourcesCreated: number;
  planningRecordsCreated: number;
};

export type ImportPlan = {
  /** Set when the sheet can't be imported at all. */
  fatal?: string;
  headerRow: number;
  columns: ColumnMap;
  rows: RowResult[];
  ops: Op[];
  summary: Summary;
};

// --- parsing one row -------------------------------------------------------

type ConfFields = Omit<ConferenceRow, "id" | "notes">;
type EditionFields = Omit<EditionRow, "id" | "conference_id" | "year" | "notes">;

type ParsedRow = {
  rowNumber: number;
  conf: ConfFields;
  year: number | null;
  edition: Partial<EditionFields>;
  datesTbd: boolean;
  centers: string[];
  themes: string[];
  deadlines: { type: string; date: string }[];
  planningStatus: string | null;
  notes: string[];
  /** Year-specific cells, kept for the conference notes when there's no year. */
  editionCells: string[];
  result: RowResult;
};

const CONF_KEYS = ["acronym", "organizer", "official_website", "description", "audience", "orientation"] as const;
const EDITION_KEYS = [
  "start_date", "end_date", "venue", "city", "region", "country", "format", "edition_url",
  "registration_cost", "estimated_travel_cost", "estimated_lodging_cost", "estimated_total_cost",
] as const;
const DB_LABELS: Record<string, string> = {
  acronym: "acronym", organizer: "organizer", official_website: "website", description: "description",
  audience: "audience", orientation: "orientation", start_date: "start date", end_date: "end date", venue: "venue",
  city: "city", region: "state/region", country: "country", format: "format", edition_url: "edition web page",
  registration_cost: "registration cost", estimated_travel_cost: "travel cost",
  estimated_lodging_cost: "lodging cost", estimated_total_cost: "total cost",
};

const THEME_ALIASES: Record<string, string> = {
  ai: "artificial intelligence", "ai/ml": "artificial intelligence", ml: "artificial intelligence",
  "machine learning": "artificial intelligence", "artificial intelligence and machine learning": "artificial intelligence",
  "data analytics": "data science", analytics: "data science", statistics: "data science", "data analytics and visualization": "data science",
  security: "cybersecurity", "cyber security": "cybersecurity", cloud: "cloud computing", "cloud and distributed computing": "cloud computing",
  health: "healthcare", "smart and connected health": "healthcare", "biomedical and health sciences": "healthcare",
  se: "software engineering", "supply chain": "logistics", "supply chain operations": "logistics",
};

const ATTENDED_YES = /^(y|yes|x|true|attended|went|✓|✔)$/i;
const ATTENDED_NO = /^(n|no|false|0)$/i;

function same(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == b;
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function blank(v: unknown): boolean {
  return v == null || (typeof v === "string" && v.trim() === "");
}

function columnName(header: string, index: number): string {
  const h = clean(header);
  if (h) return h;
  let n = index + 1;
  let s = "";
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return `Column ${s}`;
}

function parseRow(cells: string[], rowNumber: number, columns: ColumnMap, snap: Snapshot, opts: PlanOptions): ParsedRow {
  const result: RowResult = { rowNumber, name: null, year: null, outcome: "unchanged", issues: [], changes: [] };
  const warn = (message: string) => result.issues.push({ level: "warning", message });
  const info = (message: string) => result.issues.push({ level: "info", message });
  const reject = (message: string) => result.issues.push({ level: "error", message });

  const row: ParsedRow = {
    rowNumber,
    conf: { name: "", acronym: null, organizer: null, official_website: null, official_domain: null, description: null, audience: null, orientation: null },
    year: null,
    edition: {},
    datesTbd: false,
    centers: [],
    themes: [],
    deadlines: [],
    planningStatus: null,
    notes: [],
    editionCells: [],
    result,
  };

  let yearCell: number | null = null;
  let nameYear: number | null = null;
  let dates: { start: string | null; end: string | null; year: number | null } | null = null;
  let location: string | null = null;
  const deadlineCells: { type: string; raw: string; label: string }[] = [];
  let statusCell: string | null = null;

  for (const col of columns) {
    const raw = clean(cells[col.index]);
    if (raw == null) continue;
    const label = columnName(col.header, col.index);
    const keep = (problem: string) => {
      warn(`${label}: ${problem}; kept in notes.`);
      row.notes.push(`${label}: ${raw}`);
    };
    const field = col.field;
    if (!field) {
      row.notes.push(`${label}: ${raw}`);
      continue;
    }
    if (fieldTarget(field) !== "conference" && field !== "notes") row.editionCells.push(`${label}: ${raw}`);

    if (field.startsWith("deadline:")) {
      deadlineCells.push({ type: field.slice("deadline:".length), raw, label });
      continue;
    }
    const f = field as Exclude<Field, `deadline:${string}`>;
    switch (f) {
      case "name": {
        const split = splitName(raw);
        row.conf.name = split.name;
        if (split.acronym) row.conf.acronym ??= split.acronym;
        nameYear = split.year;
        break;
      }
      case "acronym":
        row.conf.acronym = raw;
        break;
      case "organizer":
        row.conf.organizer = raw;
        break;
      case "description":
        row.conf.description = raw;
        break;
      case "audience":
        row.conf.audience = raw;
        break;
      case "orientation":
        row.conf.orientation = raw;
        break;
      case "website": {
        const u = parseUrl(raw);
        if (u.value) row.conf.official_website = u.value;
        else if (u.problem) keep(u.problem);
        break;
      }
      case "edition_url": {
        const u = parseUrl(raw);
        if (u.value) row.edition.edition_url = u.value;
        else if (u.problem) keep(u.problem);
        break;
      }
      case "centers": {
        const tokens = raw.split(/[;,/&+|\n]+|\band\b/i).map((t) => t.trim()).filter(Boolean);
        for (const t of tokens) {
          const codes = /^both$/i.test(t) ? ["CAC", "CDSA"] : [t];
          for (const code of codes) {
            const center = snap.centers.find((c) => same(c.code, code) || same(c.name, code));
            if (center) row.centers.push(center.id);
            else keep(`"${t}" isn't a center`);
          }
        }
        break;
      }
      case "themes":
        for (const t of splitList(raw)) {
          const key = t.toLowerCase();
          const theme = snap.themes.find((th) => same(th.name, key) || same(th.name, THEME_ALIASES[key]));
          if (theme) row.themes.push(theme.id);
          else {
            warn(`Theme "${t}" isn't in the theme list; kept in notes. Add it under Admin and re-run to link it.`);
            row.notes.push(`${label}: ${t}`);
          }
        }
        break;
      case "year": {
        const y = parseYear(raw);
        if (y.value) yearCell = y.value;
        else if (y.problem) keep(y.problem);
        break;
      }
      case "dates": {
        const d = parseDateRange(raw);
        if (d.tbd) row.datesTbd = true;
        else if (d.value) {
          dates = d.value;
          if (d.problem) {
            info(`${label}: ${d.problem}.`);
            row.notes.push(`${label}: ${raw}`);
          }
        } else if (d.problem) keep(d.problem);
        break;
      }
      case "start_date":
      case "end_date": {
        if (isTbd(raw)) {
          row.datesTbd = true;
          break;
        }
        const d = parseDate(raw);
        if (d) row.edition[f] = d;
        else keep(`couldn't read the date "${raw}"`);
        break;
      }
      case "venue":
        row.edition.venue = raw;
        break;
      case "location":
        location = raw;
        break;
      case "city":
      case "region":
      case "country":
        row.edition[f] = raw;
        break;
      case "format": {
        const f = parseFormat(raw);
        if (f.value) row.edition.format = f.value;
        else if (f.problem) keep(f.problem);
        break;
      }
      case "registration_cost":
      case "travel_cost":
      case "lodging_cost":
      case "total_cost": {
        const key = f === "registration_cost" ? f : (`estimated_${f}` as const);
        const m = parseMoney(raw);
        if (m.value != null) {
          row.edition[key] = m.value;
          if (m.problem) warn(`${label}: ${m.problem}.`);
        } else if (m.problem) keep(m.problem);
        break;
      }
      case "notes":
        row.notes.push(raw);
        break;
      case "planning_status":
        statusCell = raw;
        break;
    }
  }

  // Name and year.
  if (!row.conf.name) {
    reject("No conference name.");
    return row;
  }
  result.name = row.conf.name;
  row.conf.official_domain = domainOf(row.conf.official_website);

  const d = dates as { start: string | null; end: string | null; year: number | null } | null;
  if (d) {
    row.edition.start_date ??= d.start;
    row.edition.end_date ??= d.end;
  }
  const firstDate = row.edition.start_date ?? row.edition.end_date;
  const dateYear = firstDate ? Number(firstDate.slice(0, 4)) : (d?.year ?? null);
  if (yearCell != null) row.year = yearCell;
  else if (nameYear != null) {
    row.year = nameYear;
    info(`Edition year ${nameYear} taken from the name.`);
  } else if (dateYear != null) row.year = dateYear;
  else if (opts.defaultYear) {
    row.year = opts.defaultYear;
    info(`No year or dates; filed under the default year ${opts.defaultYear}.`);
  }
  if (row.year != null && dateYear != null && dateYear !== row.year && !(row.edition.end_date && Number(row.edition.end_date.slice(0, 4)) === row.year)) {
    reject(`The dates are in ${dateYear} but the year says ${row.year}.`);
  }
  if (row.edition.start_date && row.edition.end_date && row.edition.end_date < row.edition.start_date) {
    reject(`The end date ${row.edition.end_date} is before the start date ${row.edition.start_date}.`);
  }
  result.year = row.year;

  // Location: separate City/State/Country columns win over a combined one.
  if (location) {
    const place = parseLocation(location);
    if (place.virtual) row.edition.format ??= "virtual";
    row.edition.city ??= place.city;
    row.edition.region ??= place.region;
    row.edition.country ??= place.country;
  }

  for (const c of deadlineCells) {
    if (isTbd(c.raw)) continue;
    let date = parseDate(c.raw, row.year);
    // "Dec 1" with no year: the latest such date on or before the conference,
    // not nine months after it.
    const start = row.edition.start_date;
    if (date && start && date > start && !parseDate(c.raw) && row.year != null) date = parseDate(c.raw, row.year - 1);
    if (date) row.deadlines.push({ type: c.type, date });
    else {
      warn(`${c.label}: couldn't read the date "${c.raw}"; kept in notes.`);
      row.notes.push(`${c.label}: ${c.raw}`);
    }
  }

  if (statusCell) {
    const s = statusCell;
    const status = ATTENDED_YES.test(s)
      ? "attended"
      : snap.planningStatuses.find((p) => same(p.code, s) || same(p.label, s) || same(p.code, s.replace(/\s+/g, "_")))?.code;
    if (status) row.planningStatus = status;
    else if (!ATTENDED_NO.test(s)) {
      warn(`Status "${s}" isn't a planning status; kept in notes.`);
      row.notes.push(`Status: ${s}`);
    }
  }

  row.centers = [...new Set(row.centers)];
  row.themes = [...new Set(row.themes)];
  return row;
}

// --- grouping and diffing --------------------------------------------------

type Group = {
  id: string;
  existing: ConferenceRow | null;
  name: string;
  rows: ParsedRow[];
};

function joinNotes(lines: string[]): string | null {
  const unique = [...new Set(lines)];
  return unique.length ? unique.join("\n") : null;
}

/** Existing notes plus ours, unless ours are already there (so re-runs don't repeat them). */
function mergedNotes(existing: string | null, ours: string | null): string | null {
  if (!ours) return null;
  if (!existing) return ours;
  if (existing.includes(ours)) return null;
  return `${existing}\n\n${ours}`;
}

export function planImport(table: Table, snap: Snapshot, opts: PlanOptions): ImportPlan {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const empty: Summary = {
    rows: 0, imported: 0, unchanged: 0, rejected: 0, needsReview: 0, conferencesCreated: 0, conferencesUpdated: 0,
    editionsCreated: 0, editionsUpdated: 0, deadlinesCreated: 0, sourcesCreated: 0, planningRecordsCreated: 0,
  };

  // Header row: the first of the top 20 rows with a conference-name column.
  let headerIndex = -1;
  let columns: ColumnMap = [];
  for (let i = 0; i < Math.min(table.length, 20); i++) {
    const map = mapColumns(table[i] ?? [], snap.deadlineTypes);
    if (map.some((c) => c.field === "name")) {
      headerIndex = i;
      columns = map;
      break;
    }
  }
  if (headerIndex < 0) {
    return {
      fatal: "Couldn't find a header row with a conference name column (for example \"Conference\" or \"Name\") in the first 20 rows.",
      headerRow: 0, columns: [], rows: [], ops: [], summary: empty,
    };
  }

  const parsed: ParsedRow[] = [];
  for (let i = headerIndex + 1; i < table.length; i++) {
    const cells = table[i] ?? [];
    if (cells.every((c) => clean(c) == null)) continue;
    parsed.push(parseRow(cells, i + 1, columns, snap, opts));
  }

  // Register existing conferences, then match each row by name, then acronym.
  const groups: Group[] = [];
  const byName = new Map<string, Group>();
  const byAcronym = new Map<string, Set<Group>>();
  const register = (g: Group, name: string, acronym: string | null) => {
    if (!byName.has(normalizedName(name))) byName.set(normalizedName(name), g);
    if (acronym) {
      const k = normalizedName(acronym);
      byAcronym.set(k, (byAcronym.get(k) ?? new Set()).add(g));
    }
  };
  for (const c of snap.conferences) {
    const g: Group = { id: c.id, existing: c, name: c.name, rows: [] };
    groups.push(g);
    register(g, c.name, c.acronym);
  }

  for (const row of parsed) {
    if (row.result.issues.some((i) => i.level === "error")) continue;
    const nameKey = normalizedName(row.conf.name);
    let group = byName.get(nameKey);
    if (!group) {
      const candidates = new Set<Group>([
        ...(row.conf.acronym ? (byAcronym.get(normalizedName(row.conf.acronym)) ?? []) : []),
        ...(row.conf.acronym && byName.get(normalizedName(row.conf.acronym)) ? [byName.get(normalizedName(row.conf.acronym))!] : []),
        ...(byAcronym.get(nameKey) ?? []),
      ]);
      if (candidates.size > 1) {
        row.result.issues.push({
          level: "error",
          message: `Matches more than one conference by acronym (${[...candidates].map((g) => g.name).join(", ")}). Use the full name.`,
        });
        continue;
      }
      group = [...candidates][0];
      if (group) row.result.issues.push({ level: "info", message: `Matched to "${group.name}" by acronym.` });
    }
    if (!group) {
      group = { id: newId(), existing: null, name: row.conf.name, rows: [] };
      groups.push(group);
    }
    register(group, row.conf.name, row.conf.acronym);
    group.rows.push(row);
  }

  const ops: Op[] = [];
  const summary = { ...empty };
  const changed = (row: ParsedRow, what: string) => row.result.changes.push(what);
  const sourceTitle = `Legacy conference list (${opts.source})`;

  for (const g of groups) {
    if (!g.rows.length) continue;
    const first = g.rows[0];
    const opsBefore = ops.length;

    // Conference fields: first row with a value wins; later disagreements are logged.
    const want: Partial<ConfFields> = {};
    const from: Record<string, ParsedRow> = {};
    for (const row of g.rows) {
      for (const k of CONF_KEYS) {
        const v = row.conf[k];
        if (blank(v)) continue;
        if (blank(want[k])) {
          want[k] = v;
          from[k] = row;
        } else if (!same(want[k], v)) {
          row.result.issues.push({ level: "warning", message: `${DB_LABELS[k]} "${v}" differs from row ${from[k].rowNumber} ("${want[k]}"); kept row ${from[k].rowNumber}'s.` });
        }
      }
    }
    if (want.official_website) want.official_domain = domainOf(want.official_website);
    const yearless = g.rows.filter((r) => r.year == null);
    for (const r of yearless) {
      if (r.editionCells.length) {
        r.result.issues.push({ level: "warning", message: "No edition year, so year-specific columns were added to the conference notes." });
      }
    }
    const confNotes = joinNotes(yearless.flatMap((r) => [...r.notes, ...r.editionCells]));

    if (!g.existing) {
      ops.push({
        kind: "insert",
        table: "conferences",
        row: {
          id: g.id,
          name: g.name,
          acronym: want.acronym ?? null,
          organizer: want.organizer ?? null,
          official_website: want.official_website ?? null,
          official_domain: want.official_domain ?? null,
          description: want.description ?? null,
          audience: want.audience ?? null,
          orientation: want.orientation ?? null,
          notes: confNotes,
        },
      });
      summary.conferencesCreated++;
      changed(first, "new conference");
    } else {
      const set: Record<string, string | number | null> = {};
      for (const k of CONF_KEYS) {
        const v = want[k];
        if (blank(v)) continue;
        const current = g.existing[k];
        if (blank(current)) {
          set[k] = v!;
          changed(from[k], `filled conference ${DB_LABELS[k]}`);
        } else if (!same(current, v)) {
          from[k].result.issues.push({ level: "warning", message: `The catalog's ${DB_LABELS[k]} is "${current}", the sheet says "${v}"; kept the catalog's.` });
        }
      }
      if (set.official_website && blank(g.existing.official_domain)) set.official_domain = want.official_domain ?? null;
      const notes = mergedNotes(g.existing.notes, confNotes);
      if (notes) {
        set.notes = notes;
        changed(yearless[0] ?? first, "added conference notes");
      }
      if (Object.keys(set).length) {
        ops.push({ kind: "update", table: "conferences", id: g.id, set });
      }
    }

    // Themes and centers are only ever added, never removed.
    const haveThemes = new Set(snap.conferenceThemes.filter((t) => t.conference_id === g.id).map((t) => t.theme_id));
    const haveCenters = new Set(snap.centerInterests.filter((t) => t.conference_id === g.id).map((t) => t.center_id));
    for (const row of g.rows) {
      for (const theme_id of row.themes) {
        if (haveThemes.has(theme_id)) continue;
        haveThemes.add(theme_id);
        ops.push({ kind: "insert", table: "conference_themes", row: { conference_id: g.id, theme_id } });
        changed(row, `added theme ${snap.themes.find((t) => t.id === theme_id)?.name}`);
      }
      for (const center_id of row.centers) {
        if (haveCenters.has(center_id)) continue;
        haveCenters.add(center_id);
        ops.push({ kind: "insert", table: "conference_center_interests", row: { conference_id: g.id, center_id, relevance: "potential" } });
        changed(row, `added center ${snap.centers.find((c) => c.id === center_id)?.code}`);
      }
    }

    const haveSources = new Set(
      snap.sources.filter((s) => s.conference_id === g.id).map((s) => `${s.edition_id ?? ""}|${s.url}`),
    );
    const addSource = (row: ParsedRow, url: string, editionId: string | null) => {
      const key = `${editionId ?? ""}|${url}`;
      if (haveSources.has(key)) return;
      haveSources.add(key);
      ops.push({
        kind: "insert",
        table: "source_evidence",
        row: {
          id: newId(),
          conference_id: g.id,
          edition_id: editionId,
          url,
          source_type: "official",
          title: sourceTitle,
          verification_status: "unverified",
          metadata: { imported_from: opts.source, row: row.rowNumber },
        },
      });
      summary.sourcesCreated++;
      changed(row, editionId ? "added edition source link" : "added source link");
    };
    if (want.official_website) addSource(from.official_website, want.official_website, null);

    // Editions, one per year.
    const years = [...new Set(g.rows.map((r) => r.year).filter((y): y is number => y != null))];
    for (const year of years) {
      const rows = g.rows.filter((r) => r.year === year);
      const existing = snap.editions.find((e) => e.conference_id === g.id && e.year === year) ?? null;
      const editionId = existing?.id ?? newId();

      const wantE: Partial<EditionFields> = {};
      const fromE: Record<string, ParsedRow> = {};
      for (const row of rows) {
        for (const k of EDITION_KEYS) {
          const v = row.edition[k];
          if (blank(v)) continue;
          if (blank(wantE[k])) {
            (wantE as Record<string, unknown>)[k] = v;
            fromE[k] = row;
          } else if (!same(wantE[k], v)) {
            row.result.issues.push({ level: "warning", message: `${year} ${DB_LABELS[k]} "${v}" differs from row ${fromE[k].rowNumber} ("${wantE[k]}"); kept row ${fromE[k].rowNumber}'s.` });
          }
        }
      }
      if (wantE.start_date && wantE.end_date && wantE.end_date < wantE.start_date) {
        rows[0].result.issues.push({ level: "warning", message: `${year} dates from different rows don't fit together; dates left out.` });
        delete wantE.start_date;
        delete wantE.end_date;
      }
      const notes = joinNotes(rows.flatMap((r) => r.notes));

      if (!existing) {
        const tbd = rows.some((r) => r.datesTbd) && !wantE.start_date;
        ops.push({
          kind: "insert",
          table: "conference_editions",
          row: {
            id: editionId,
            conference_id: g.id,
            year,
            ...Object.fromEntries(EDITION_KEYS.map((k) => [k, wantE[k] ?? null])),
            information_status: tbd ? "not_yet_published" : "needs_verification",
            notes,
          },
        });
        summary.editionsCreated++;
        changed(rows[0], `new ${year} edition`);
      } else {
        const set: Record<string, string | number | null> = {};
        for (const k of EDITION_KEYS) {
          const v = wantE[k];
          if (blank(v)) continue;
          const current = existing[k];
          if (blank(current)) {
            set[k] = v!;
            changed(fromE[k], `filled ${year} ${DB_LABELS[k]}`);
          } else if (!same(current, v)) {
            fromE[k].result.issues.push({ level: "warning", message: `The catalog's ${year} ${DB_LABELS[k]} is "${current}", the sheet says "${v}"; kept the catalog's.` });
          }
        }
        // Filling one date must not leave the pair out of order.
        const start = (set.start_date ?? existing.start_date) as string | null;
        const end = (set.end_date ?? existing.end_date) as string | null;
        if (start && end && end < start && (set.start_date || set.end_date)) {
          fromE.start_date?.result.issues.push({ level: "warning", message: `${year} dates don't fit the catalog's dates; left them out.` });
          delete set.start_date;
          delete set.end_date;
        }
        const n = mergedNotes(existing.notes, notes);
        if (n) {
          set.notes = n;
          changed(rows[0], `added ${year} notes`);
        }
        if (Object.keys(set).length) {
          ops.push({ kind: "update", table: "conference_editions", id: editionId, set });
          summary.editionsUpdated++;
        }
      }

      if (wantE.edition_url) addSource(fromE.edition_url, wantE.edition_url, editionId);

      // Deadlines: one per type per edition; the catalog's wins.
      const haveDeadlines = snap.deadlines.filter((d) => d.edition_id === editionId);
      const planned = new Map<string, { date: string; row: ParsedRow }>();
      for (const row of rows) {
        for (const dl of row.deadlines) {
          const label = snap.deadlineTypes.find((t) => t.code === dl.type)?.label ?? dl.type;
          const prior = planned.get(dl.type);
          if (prior) {
            if (prior.date !== dl.date) row.result.issues.push({ level: "warning", message: `${label} ${dl.date} differs from row ${prior.row.rowNumber} (${prior.date}); kept row ${prior.row.rowNumber}'s.` });
            continue;
          }
          planned.set(dl.type, { date: dl.date, row });
          const existingOfType = haveDeadlines.filter((d) => d.deadline_type === dl.type);
          if (existingOfType.some((d) => d.due_date === dl.date)) continue;
          if (existingOfType.length) {
            row.result.issues.push({ level: "warning", message: `The catalog already has a ${label} deadline (${existingOfType[0].due_date}); skipped ${dl.date}.` });
            continue;
          }
          ops.push({
            kind: "insert",
            table: "deadlines",
            row: { id: newId(), edition_id: editionId, deadline_type: dl.type, due_date: dl.date, verification_status: "unverified", notes: `From the ${sourceTitle.charAt(0).toLowerCase()}${sourceTitle.slice(1)}` },
          });
          summary.deadlinesCreated++;
          changed(row, `added ${label} deadline`);
        }
      }

      // Planning status needs a center: planning records are per center. Only
      // the row's own centers count; the conference's other interests (from the
      // catalog or other rows) say nothing about who attended.
      const havePlans = snap.planningRecords.filter((p) => p.edition_id === editionId);
      const plannedCenters = new Set<string>();
      for (const row of rows) {
        if (!row.planningStatus) continue;
        if (opts.canPlan === false) {
          row.result.issues.push({ level: "warning", message: "Has a planning status, but your role can't record planning; ask a coordinator or finance officer." });
          continue;
        }
        const centers = row.centers;
        if (!centers.length) {
          row.result.issues.push({ level: "warning", message: "Has a planning status but no center, so no planning record was made." });
          continue;
        }
        for (const center_id of centers) {
          if (plannedCenters.has(center_id)) continue;
          plannedCenters.add(center_id);
          const code = snap.centers.find((c) => c.id === center_id)?.code;
          const current = havePlans.find((p) => p.center_id === center_id);
          if (current) {
            if (current.status_code !== row.planningStatus) {
              row.result.issues.push({ level: "warning", message: `${code}'s ${year} planning status is already "${current.status_code}"; kept it.` });
            }
            continue;
          }
          if (row.planningStatus === "attended" && (wantE.start_date ?? existing?.start_date ?? "9999") > today) {
            row.result.issues.push({ level: "warning", message: `Marked attended, but the ${year} edition hasn't happened yet.` });
          }
          ops.push({ kind: "insert", table: "planning_records", row: { edition_id: editionId, center_id, status_code: row.planningStatus } });
          summary.planningRecordsCreated++;
          changed(row, `${code} ${year} status ${row.planningStatus}`);
        }
      }
    }

    if (g.existing && ops.length > opsBefore) summary.conferencesUpdated++;
  }

  // Row outcomes.
  for (const row of parsed) {
    const r = row.result;
    if (r.issues.some((i) => i.level === "error")) r.outcome = "rejected";
    else if (r.changes.some((c) => c === "new conference" || /^new \d{4} edition$/.test(c))) r.outcome = "new";
    else if (r.changes.length) r.outcome = "updated";
    else r.outcome = "unchanged";
  }
  const rows = parsed.map((p) => p.result);
  summary.rows = rows.length;
  summary.rejected = rows.filter((r) => r.outcome === "rejected").length;
  summary.unchanged = rows.filter((r) => r.outcome === "unchanged").length;
  summary.imported = rows.length - summary.rejected - summary.unchanged;
  summary.needsReview = rows.filter((r) => r.outcome !== "rejected" && r.issues.some((i) => i.level === "warning")).length;

  return { headerRow: headerIndex + 1, columns, rows, ops: orderOps(ops), summary };
}

const TABLE_ORDER: InsertTable[] = [
  "conferences", "conference_themes", "conference_center_interests", "conference_editions", "source_evidence", "deadlines", "planning_records",
];

/** Parents before children, so foreign keys resolve. */
function orderOps(ops: Op[]): Op[] {
  const rank = (o: Op) => (o.kind === "update" ? -1 : TABLE_ORDER.indexOf(o.table));
  return ops.map((o, i) => [o, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([o]) => o);
}
