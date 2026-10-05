// Cleanup rules for legacy spreadsheet values (SCRUM-28). Each parser returns
// a clean value or null; anything it can't use is reported, never guessed.

export type Parsed<T> = { value: T | null; problem?: string; tbd?: boolean };

const TBD = /^(tbd|tba|tbc|n\/?a|none|unknown|not (yet )?(announced|published|available|posted)|pending|-+|\?+)$/i;

export function isTbd(raw: string): boolean {
  return TBD.test(raw.trim());
}

/** Collapses whitespace (including non-breaking spaces and newlines). */
export function clean(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const t = raw.replace(/[\s ]+/g, " ").trim();
  return t === "" ? null : t;
}

/** Same key as conferences.normalized_name in the database. */
export function normalizedName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

// --- dates -----------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const t = Date.UTC(y, m - 1, d);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function tidyDateText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[‒-―]/g, "-")
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s*/g, "")
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** One calendar date. `fallbackYear` fills in "March 3" when the year is elsewhere. */
export function parseDate(raw: string, fallbackYear?: number | null): string | null {
  const s = tidyDateText(raw);
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t]\d{1,2}:\d{2}.*)?$/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) return iso(+m[3], +m[1], +m[2]); // US m/d/y
  if ((m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(new RegExp(`^${MONTH} (\\d{1,2}),? (\\d{4})$`)))) return iso(+m[3], MONTHS[m[1]], +m[2]);
  if ((m = s.match(new RegExp(`^(\\d{1,2}) ${MONTH},? (\\d{4})$`)))) return iso(+m[3], MONTHS[m[2]], +m[1]);
  if (fallbackYear && (m = s.match(new RegExp(`^${MONTH} (\\d{1,2})$`)))) return iso(fallbackYear, MONTHS[m[1]], +m[2]);
  if (fallbackYear && (m = s.match(new RegExp(`^(\\d{1,2}) ${MONTH}$`)))) return iso(fallbackYear, MONTHS[m[2]], +m[1]);
  if (fallbackYear && (m = s.match(/^(\d{1,2})\/(\d{1,2})$/))) return iso(fallbackYear, +m[1], +m[2]);
  // Excel day number that lost its date format on the way to CSV.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 20000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000).toISOString().slice(0, 10);
  }
  return null;
}

export type DateRange = { start: string | null; end: string | null; year: number | null };

/** "March 3-5, 2026", "Mar 30 - Apr 2, 2026", "3/3/2026 - 3/5/2026", "2026-03-03 to 2026-03-05", "March 2026", "Fall 2026". */
export function parseDateRange(raw: string): Parsed<DateRange> {
  if (isTbd(raw)) return { value: null, tbd: true };
  const s = tidyDateText(raw);
  let m: RegExpMatchArray | null;

  const single = parseDate(s);
  if (single) return { value: { start: single, end: null, year: +single.slice(0, 4) } };

  // Month d-d, yyyy
  if ((m = s.match(new RegExp(`^${MONTH} (\\d{1,2}) ?(?:-|to|through|thru|&|and) ?(\\d{1,2}),? (\\d{4})$`)))) {
    const y = +m[4];
    const start = iso(y, MONTHS[m[1]], +m[2]);
    const end = iso(y, MONTHS[m[1]], +m[3]);
    if (start && end) return { value: { start, end, year: y } };
  }
  // d-d Month yyyy
  if ((m = s.match(new RegExp(`^(\\d{1,2}) ?(?:-|to) ?(\\d{1,2}) ${MONTH},? (\\d{4})$`)))) {
    const y = +m[4];
    const start = iso(y, MONTHS[m[3]], +m[1]);
    const end = iso(y, MONTHS[m[3]], +m[2]);
    if (start && end) return { value: { start, end, year: y } };
  }
  // Two full or partial dates around a separator.
  const pairs: string[][] = [s.split(/\s+(?:-|to|through|thru)\s+/)];
  for (let i = s.indexOf("-"); i > 0; i = s.indexOf("-", i + 1)) pairs.push([s.slice(0, i), s.slice(i + 1)]); // "3/3/2026-3/5/2026"
  for (const pair of pairs.filter((p) => p.length === 2).map((p) => p.map((x) => x.trim()))) {
    const endYear = pair[1].match(/(\d{4})\s*$/)?.[1];
    const end = parseDate(pair[1]);
    let start = parseDate(pair[0], endYear ? +endYear : null);
    if (end && start && start.slice(5, 7) > end.slice(5, 7) && !/\d{4}/.test(pair[0])) {
      start = parseDate(pair[0], +end.slice(0, 4) - 1); // "Dec 30 - Jan 2, 2027"
    }
    if (start && end) return { value: { start, end, year: +start.slice(0, 4) } };
  }
  // Month yyyy / season yyyy: only the year is usable.
  if ((m = s.match(new RegExp(`^(?:${MONTH}|spring|summer|fall|autumn|winter|early|mid|late)[a-z\\s-]* (\\d{4})$`)))) {
    return { value: { start: null, end: null, year: +m[2] }, problem: `only the year could be read from "${raw.trim()}"` };
  }
  if ((m = s.match(/^(\d{4})$/))) return { value: { start: null, end: null, year: +m[1] } };
  return { value: null, problem: `couldn't read the dates "${raw.trim()}"` };
}

export function parseYear(raw: string): Parsed<number> {
  if (isTbd(raw)) return { value: null, tbd: true };
  const years = raw.match(/\b(19[5-9]\d|20\d\d|2100)\b/g);
  if (!years) return { value: null, problem: `"${raw.trim()}" isn't a year` };
  if (new Set(years).size > 1) return { value: null, problem: `"${raw.trim()}" has more than one year` };
  return { value: Number(years[0]) };
}

// --- money -----------------------------------------------------------------

export function parseMoney(raw: string): Parsed<number> {
  const s = raw.trim().toLowerCase();
  if (/^(free|no cost|none|\$?0+(\.0+)?)$/.test(s)) return { value: 0 };
  if (isTbd(s)) return { value: null, tbd: true };
  const amounts = [...s.replace(/,(?=\d{3}\b)/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  const textLeft = s.replace(/usd|us\$|\$|[\d.,\s-]|to/g, "");
  if (amounts.length === 1 && textLeft === "") return { value: amounts[0] };
  if (amounts.length === 2 && textLeft === "") {
    return { value: Math.max(...amounts), problem: `"${raw.trim()}" is a range; used the higher amount` };
  }
  return { value: null, problem: `"${raw.trim()}" isn't a single amount` };
}

// --- web addresses ---------------------------------------------------------

export function parseUrl(raw: string): Parsed<string> {
  let s = raw.trim();
  if (isTbd(s)) return { value: null, tbd: true };
  if (/^www\.|^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if ((u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".")) return { value: u.toString() };
  } catch {}
  return { value: null, problem: `"${raw.trim()}" isn't a web address` };
}

export function domainOf(url: string | null): string | null {
  if (!url) return null;
  return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
}

// --- names -----------------------------------------------------------------

/**
 * Splits identity from year-specific text in a name cell:
 * "MIT Undergraduate Research Technology Conference (MIT URTC) 2026"
 *   -> name "MIT Undergraduate Research Technology Conference", acronym "MIT URTC", year 2026.
 */
export function splitName(raw: string): { name: string; acronym: string | null; year: number | null } {
  let name = raw.replace(/\s+/g, " ").trim();
  let year: number | null = null;
  const y = name.match(/^(20\d\d)\s+(.+)$/) ?? name.match(/^(.+?)[\s,'-]+(20\d\d)$/);
  if (y) {
    const [yearPart, rest] = /^20\d\d$/.test(y[1]) ? [y[1], y[2]] : [y[2], y[1]];
    year = Number(yearPart);
    name = rest.trim();
  }
  let acronym: string | null = null;
  const a = name.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (a && /[A-Z]/.test(a[2]) && a[2].length <= 20 && a[2].split(" ").length <= 3 && a[2] === a[2].replace(/[a-z]{4,}/g, "")) {
    name = a[1].trim();
    acronym = a[2].trim();
  }
  return { name, acronym, year };
}

// --- places and formats ----------------------------------------------------

const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" "),
);
const US_NAMES = /^(usa|us|u\.s\.a?\.?|united states( of america)?)$/i;

export type Place = { city: string | null; region: string | null; country: string | null; virtual: boolean };

/** "Atlanta, GA" / "Cambridge, MA, USA" / "Toronto, Canada" / "Virtual". */
export function parseLocation(raw: string): Place {
  const s = raw.trim();
  if (/^(virtual|online|remote|web(inar)?)$/i.test(s)) return { city: null, region: null, country: null, virtual: true };
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  const out: Place = { city: null, region: null, country: null, virtual: false };
  if (parts.length === 1) {
    out.city = parts[0];
  } else if (parts.length === 2) {
    out.city = parts[0];
    if (US_STATES.has(parts[1].toUpperCase())) {
      out.region = parts[1].toUpperCase();
      out.country = "USA";
    } else out.country = US_NAMES.test(parts[1]) ? "USA" : parts[1];
  } else {
    out.city = parts.slice(0, parts.length - 2).join(", ");
    out.region = US_STATES.has(parts[parts.length - 2].toUpperCase()) ? parts[parts.length - 2].toUpperCase() : parts[parts.length - 2];
    out.country = US_NAMES.test(parts[parts.length - 1]) ? "USA" : parts[parts.length - 1];
  }
  return out;
}

export type Format = "in_person" | "virtual" | "hybrid";

export function parseFormat(raw: string): Parsed<Format> {
  const s = raw.trim().toLowerCase();
  if (/hybrid|both/.test(s)) return { value: "hybrid" };
  if (/virtual|online|remote|zoom/.test(s)) return { value: "virtual" };
  if (/in[\s-]?person|on[\s-]?site|onsite|face/.test(s)) return { value: "in_person" };
  if (isTbd(s)) return { value: null, tbd: true };
  return { value: null, problem: `"${raw.trim()}" isn't in person, virtual or hybrid` };
}

/** Splits a multi-value cell ("AI; Cybersecurity, IoT"). Slashes stay, so "AR/VR" is one value. */
export function splitList(raw: string): string[] {
  return raw
    .split(/[;,|\n•]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
