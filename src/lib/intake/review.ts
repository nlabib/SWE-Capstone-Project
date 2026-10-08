import type { CandidateTarget } from "./extract.ts";

// Field rules for reviewing extracted candidates (SCRUM-42/44). Kept free of
// Supabase so the overwrite rules can be unit tested.

export type FieldKind = "text" | "longtext" | "date" | "year" | "url" | "format";

export type FieldDef = { label: string; kind: FieldKind };

export const CONFERENCE_FIELDS: Record<string, FieldDef> = {
  name: { label: "Conference name", kind: "text" },
  acronym: { label: "Acronym", kind: "text" },
  organizer: { label: "Organizer", kind: "text" },
  description: { label: "Description", kind: "longtext" },
};

export const EDITION_FIELDS: Record<string, FieldDef> = {
  year: { label: "Year", kind: "year" },
  edition_label: { label: "Edition name", kind: "text" },
  start_date: { label: "Start date", kind: "date" },
  end_date: { label: "End date", kind: "date" },
  format: { label: "Format", kind: "format" },
  venue: { label: "Venue", kind: "text" },
  city: { label: "City", kind: "text" },
  region: { label: "State or region", kind: "text" },
  country: { label: "Country", kind: "text" },
  edition_url: { label: "Edition website", kind: "url" },
};

const FORMATS = ["in_person", "virtual", "hybrid"] as const;

/** The definition for a suggestion's field, or null if it isn't one we review. */
export function fieldDef(target: CandidateTarget | string, field: string, deadlineLabel?: string): FieldDef | null {
  if (target === "conferences") return CONFERENCE_FIELDS[field] ?? null;
  if (target === "conference_editions") return EDITION_FIELDS[field] ?? null;
  if (target === "deadlines") return { label: deadlineLabel ?? field, kind: "date" };
  return null;
}

export class InvalidValue extends Error {}

/** Turn the reviewer's (possibly corrected) text into a value for the column. */
export function parseReviewedValue(def: FieldDef, raw: string): string | number | null {
  const t = raw.trim();
  if (t === "") return null;
  switch (def.kind) {
    case "date":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t))) throw new InvalidValue(`${def.label} must be a date.`);
      return t;
    case "year": {
      const n = Number(t);
      if (!Number.isInteger(n) || n < 1950 || n > 2100) throw new InvalidValue(`${def.label} must be a year between 1950 and 2100.`);
      return n;
    }
    case "url":
      try {
        const u = new URL(t);
        if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
      } catch {}
      throw new InvalidValue(`${def.label} must be a web address starting with http:// or https://.`);
    case "format":
      if (!(FORMATS as readonly string[]).includes(t)) throw new InvalidValue(`Choose a valid ${def.label.toLowerCase()}.`);
      return t;
    case "longtext":
      return t.slice(0, 2000);
    default:
      return t.slice(0, 300);
  }
}

/** Compare catalog values loosely: "2027" equals 2027, null equals "". */
export function sameValue(a: unknown, b: unknown): boolean {
  // Trailing slashes don't make a different web address.
  const norm = (v: unknown) => (v == null || v === "" ? null : String(v).trim().replace(/(:\/\/[^/]+.*?)\/+$/, "$1"));
  return norm(a) === norm(b);
}

export type ReviewDecision = {
  accepted: boolean;
  /** What the catalog held when the value was extracted. */
  currentAtExtraction: unknown;
  /** What the catalog holds now. */
  currentNow: unknown;
  /** The value about to be written, when known. */
  writing?: unknown;
};

/**
 * Whether an accepted value may be written (no silent overwrites, SCRUM-44).
 * "stale" means someone changed the record after the value was extracted, so
 * the reviewer compared against something that is no longer there. A record
 * that already holds the value being written isn't stale: that is what a
 * retry finds after an approval that stopped part way.
 */
export function writeCheck(d: ReviewDecision): "write" | "skip" | "stale" {
  if (!d.accepted) return "skip";
  if (d.writing !== undefined && d.currentNow != null && sameValue(d.writing, d.currentNow)) return "write";
  if (!sameValue(d.currentAtExtraction, d.currentNow)) return "stale";
  return "write";
}

/** Whether a suggestion should start ticked on the review screen. */
export function acceptByDefault(current: unknown, proposed: unknown): boolean {
  // Filling an empty field is safe to suggest; replacing a recorded value
  // must be an explicit choice.
  return current == null || current === "" ? proposed != null : false;
}

export function displayValue(v: unknown): string {
  if (v == null || v === "") return "";
  return String(v);
}
