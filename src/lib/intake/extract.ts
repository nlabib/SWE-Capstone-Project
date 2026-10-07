// Structured extraction from a conference page (SDS 3.2/4.4, SCRUM-37).
// Deterministic rules only: JSON-LD Event data first, then OpenGraph and meta
// tags, then patterns in the page text. Every value comes from the page; a
// field the page doesn't state is left out rather than guessed. Results are
// candidates for a person to review, never catalog values on their own.

export type CandidateTarget = "conferences" | "conference_editions" | "deadlines";

export type Candidate = {
  target: CandidateTarget;
  /** Column name, or the deadline type code when target is "deadlines". */
  field: string;
  value: string | number;
  /** 0..1: JSON-LD is most trusted, loose text patterns least. */
  confidence: number;
  /** Where on the page the value came from, shown to the reviewer. */
  evidence: string;
};

export type Extraction = {
  title: string | null;
  candidates: Candidate[];
  /** JSON-LD @types seen, kept with the source for provenance. */
  jsonLdTypes: string[];
};

const CONFIDENCE = { jsonLd: 0.9, meta: 0.7, title: 0.6, text: 0.5, deadline: 0.4 } as const;

// ---------------------------------------------------------------------------
// HTML helpers (regex based: pages are untrusted and we only read them)
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function clean(s: string | null | undefined, max = 300): string | null {
  if (s == null) return null;
  const t = decodeEntities(String(s)).replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return out;
}

function metaTags(html: string): Map<string, string> {
  const meta = new Map<string, string>();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? "").toLowerCase();
    if (key && a.content && !meta.has(key)) meta.set(key, a.content);
  }
  return meta;
}

/** Visible text, one line per block element, without scripts or styles. */
export function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/dt|\/dd|\/td|\/th)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function jsonLdObjects(html: string): Json[] {
  const out: Json[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (node && typeof node === "object") {
      const o = node as Json;
      out.push(o);
      if (o["@graph"]) visit(o["@graph"]);
    }
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1].trim()));
    } catch {
      // Broken JSON-LD is common; skip it.
    }
  }
  return out;
}

function types(o: Json): string[] {
  const t = o["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

function str(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return str(v[0]);
  if (v && typeof v === "object" && "name" in v) return str((v as Json).name);
  return null;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const DASH = "\\s*(?:-|–|—|to|until|through)\\s*";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const YEAR = "(20\\d{2})";

function monthIndex(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase());
}

function iso(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

/** YYYY-MM-DD from an ISO date or datetime, or null. */
function isoDay(v: unknown): string | null {
  const s = str(v);
  const m = s && /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? iso(+m[1], +m[2] - 1, +m[3]) : null;
}

export type DateRange = { start: string; end: string | null; text: string };

/** Date ranges written out in text, in the order they appear. */
export function findDateRanges(text: string): DateRange[] {
  const found: { index: number; range: DateRange }[] = [];
  const add = (index: number, text: string, start: string | null, end: string | null) => {
    if (start && (!end || end >= start)) found.push({ index, range: { start, end: end === start ? null : end, text } });
  };
  const patterns: [RegExp, (m: RegExpExecArray) => [string | null, string | null]][] = [
    // June 30 - July 2, 2027
    [new RegExp(`${MONTH}\\s+${DAY}${DASH}${MONTH}\\s+${DAY},?\\s+${YEAR}`, "gi"), (m) => [iso(+m[5], monthIndex(m[1]), +m[2]), iso(+m[5], monthIndex(m[3]), +m[4])]],
    // June 9-12, 2027
    [new RegExp(`${MONTH}\\s+${DAY}${DASH}${DAY},?\\s+${YEAR}`, "gi"), (m) => [iso(+m[4], monthIndex(m[1]), +m[2]), iso(+m[4], monthIndex(m[1]), +m[3])]],
    // 30 June - 2 July 2027
    [new RegExp(`\\b${DAY}\\s+${MONTH}${DASH}${DAY}\\s+${MONTH},?\\s+${YEAR}`, "gi"), (m) => [iso(+m[5], monthIndex(m[2]), +m[1]), iso(+m[5], monthIndex(m[4]), +m[3])]],
    // 9-12 June 2027
    [new RegExp(`\\b${DAY}${DASH}${DAY}\\s+${MONTH},?\\s+${YEAR}`, "gi"), (m) => [iso(+m[4], monthIndex(m[3]), +m[1]), iso(+m[4], monthIndex(m[3]), +m[2])]],
    // 2027-06-09 to 2027-06-12
    [/\b(20\d{2})-(\d{2})-(\d{2})\s*(?:-|–|to)\s*(20\d{2})-(\d{2})-(\d{2})\b/g, (m) => [iso(+m[1], +m[2] - 1, +m[3]), iso(+m[4], +m[5] - 1, +m[6])]],
  ];
  const taken: [number, number][] = [];
  for (const [re, toDates] of patterns) {
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const span: [number, number] = [m.index, m.index + m[0].length];
      if (taken.some(([a, b]) => span[0] < b && span[1] > a)) continue;
      taken.push(span);
      add(m.index, m[0], ...toDates(m));
    }
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.range);
}

/** First single date in a snippet: "March 1, 2027", "1 March 2027", "2027-03-01", or without a year. */
export function findDate(snippet: string): { month: number; day: number; year: number | null } | null {
  const patterns: [RegExp, (m: RegExpExecArray) => { month: number; day: number; year: number | null }][] = [
    [/\b(20\d{2})-(\d{2})-(\d{2})\b/, (m) => ({ year: +m[1], month: +m[2] - 1, day: +m[3] })],
    [new RegExp(`${MONTH}\\s+${DAY}(?:,?\\s+${YEAR})?`, "i"), (m) => ({ month: monthIndex(m[1]), day: +m[2], year: m[3] ? +m[3] : null })],
    [new RegExp(`\\b${DAY}\\s+${MONTH}(?:,?\\s+${YEAR})?`, "i"), (m) => ({ month: monthIndex(m[2]), day: +m[1], year: m[3] ? +m[3] : null })],
  ];
  let best: { index: number; value: { month: number; day: number; year: number | null } } | null = null;
  for (const [re, toDate] of patterns) {
    const m = re.exec(snippet);
    if (m && (!best || m.index < best.index)) best = { index: m.index, value: toDate(m) };
  }
  return best?.value ?? null;
}

// Deadline types we look for, by code from public.deadline_types. Order
// matters: more specific phrases come first so "abstract submission
// deadline" isn't read as a generic submission deadline.
const DEADLINE_RULES: [string, RegExp][] = [
  ["camera_ready", /camera[\s-]?ready/i],
  ["acceptance_notification", /notification|acceptance|author notif/i],
  ["abstract_submission", /abstracts?\s*(submission|registration|deadline|due)/i],
  ["full_paper_submission", /((full|research|technical)\s+)?papers?\s*(submission|deadline|due)|submission\s*deadline/i],
  ["early_registration", /early[\s-]?(bird|registration)/i],
  ["final_registration", /registration\s*(deadline|closes|ends)|(last|final)\s+day\s+to\s+register/i],
  ["speaking_proposal", /(talk|speaker|session|workshop|panel|tutorial)\s+proposals?/i],
  ["sponsorship_exhibitor", /(sponsor(ship)?|exhibit(or|ion)?)\s*(deadline|applications?|commitment)/i],
  ["hotel", /(hotel|room block|accommodation)\s*(booking|reservation|deadline|cut-?off|rate)/i],
  ["call_for_papers", /call\s+for\s+(papers|contributions|submissions)|\bcfp\b/i],
];

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const FORMAT_FROM_MODE: Record<string, string> = {
  offlineeventattendancemode: "in_person",
  onlineeventattendancemode: "virtual",
  mixedeventattendancemode: "hybrid",
};

/** "ICSE 2027", "NeurIPS 2027": a short capitalised name right before a year. */
const ACRONYM_YEAR = /\b([A-Z][A-Za-z0-9&]*[A-Z][A-Za-z0-9&-]*)\s?['’]?(20\d{2})\b/;

export function extractConferenceInfo(html: string, pageUrl: string, options: { today?: string } = {}): Extraction {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  const add = (target: CandidateTarget, field: string, value: string | number | null | undefined, confidence: number, evidence: string) => {
    if (value == null || value === "") return;
    const key = `${target}.${field}`;
    if (seen.has(key)) return; // first (most trusted) source wins
    seen.add(key);
    candidates.push({ target, field, value, confidence, evidence });
  };

  const meta = metaTags(html);
  const titleTag = clean(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]);
  const ogTitle = clean(meta.get("og:title"));
  const title = ogTitle ?? titleTag;
  const objects = jsonLdObjects(html);
  const jsonLdTypes = [...new Set(objects.flatMap(types))];
  const event = objects.find((o) => types(o).some((t) => /Event$/.test(t)));

  // 1. JSON-LD Event
  if (event) {
    const name = clean(str(event.name));
    const start = isoDay(event.startDate);
    const end = isoDay(event.endDate);
    add("conference_editions", "start_date", start, CONFIDENCE.jsonLd, "Event data (startDate)");
    add("conference_editions", "end_date", end && end !== start ? end : null, CONFIDENCE.jsonLd, "Event data (endDate)");
    const mode = str(event.eventAttendanceMode)?.split("/").pop()?.toLowerCase();
    add("conference_editions", "format", mode ? FORMAT_FROM_MODE[mode] : null, CONFIDENCE.jsonLd, "Event data (attendance mode)");
    const locations = Array.isArray(event.location) ? event.location : [event.location];
    const place = locations.find((l): l is Json => !!l && typeof l === "object" && !types(l as Json).includes("VirtualLocation"));
    if (place) {
      add("conference_editions", "venue", clean(str(place.name)), CONFIDENCE.jsonLd, "Event data (location)");
      const address = place.address;
      if (address && typeof address === "object") {
        const a = address as Json;
        add("conference_editions", "city", clean(str(a.addressLocality)), CONFIDENCE.jsonLd, "Event data (address)");
        add("conference_editions", "region", clean(str(a.addressRegion)), CONFIDENCE.jsonLd, "Event data (address)");
        add("conference_editions", "country", clean(str(a.addressCountry)), CONFIDENCE.jsonLd, "Event data (address)");
      }
    } else if (typeof event.location === "string") {
      add("conference_editions", "venue", clean(event.location), CONFIDENCE.jsonLd, "Event data (location)");
    }
    add("conferences", "organizer", clean(str(event.organizer)), CONFIDENCE.jsonLd, "Event data (organizer)");
    add("conferences", "description", clean(str(event.description), 600), CONFIDENCE.jsonLd, "Event data (description)");
    if (name) {
      const ay = ACRONYM_YEAR.exec(name);
      if (ay) add("conference_editions", "edition_label", `${ay[1]} ${ay[2]}`, CONFIDENCE.jsonLd, "Event data (name)");
      const base = name.replace(/\s*['’]?20\d{2}\b/g, "").replace(/\s{2,}/g, " ").trim();
      // "ICSE 2027" names the edition; the page title usually spells out the full name.
      if (/\s/.test(base)) add("conferences", "name", base, CONFIDENCE.jsonLd, "Event data (name)");
    }
  }

  // 2. OpenGraph, meta description and <title>
  const siteName = clean(meta.get("og:site_name"));
  add("conferences", "description", clean(meta.get("og:description") ?? meta.get("description"), 600), CONFIDENCE.meta, "Page description");
  for (const [source, label] of [[ogTitle, "Page title (OpenGraph)"], [titleTag, "Page title"]] as const) {
    const ay = source && ACRONYM_YEAR.exec(source);
    if (ay) add("conference_editions", "edition_label", `${ay[1]} ${ay[2]}`, CONFIDENCE.title, label);
  }
  if (title) {
    // "ICSE 2027 | International Conference on Software Engineering" -> longest part without the year.
    const parts = title
      .split(/\s+[|·•–—-]\s+|:\s+/)
      .map((p) => p.replace(/\s*['’]?20\d{2}\b/g, "").trim())
      .filter((p) => p.length > 2 && !/^(home|welcome|index)$/i.test(p));
    const longest = parts.sort((a, b) => b.length - a.length)[0];
    add("conferences", "name", longest ?? siteName, CONFIDENCE.title, "Page title");
  }
  const label = candidates.find((c) => c.field === "edition_label")?.value;
  if (typeof label === "string") add("conferences", "acronym", label.replace(/\s*20\d{2}$/, ""), CONFIDENCE.title, "Edition name");

  // 3. Page text
  const text = pageText(html);
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const lastYear = `${Number(today.slice(0, 4)) - 1}`;
  if (!seen.has("conference_editions.start_date")) {
    // The first plausible range near the top of the page is usually the event itself.
    const range = findDateRanges(text.slice(0, 4000)).find((r) => r.start.slice(0, 4) >= lastYear);
    if (range) {
      add("conference_editions", "start_date", range.start, CONFIDENCE.text, `Page text: “${range.text}”`);
      add("conference_editions", "end_date", range.end, CONFIDENCE.text, `Page text: “${range.text}”`);
    }
  }
  if (!seen.has("conference_editions.format")) {
    const f = /\b(hybrid|virtual|online|in[\s-]person)\s+(conference|event|symposium|meeting)\b/i.exec(text);
    if (f) {
      const word = f[1].toLowerCase();
      add("conference_editions", "format", word === "hybrid" ? "hybrid" : word.startsWith("in") ? "in_person" : "virtual", CONFIDENCE.deadline, `Page text: “${f[0]}”`);
    }
  }

  const startDate = candidates.find((c) => c.field === "start_date")?.value as string | undefined;
  const yearFromLabel = typeof label === "string" ? Number(label.slice(-4)) : null;
  const year = startDate ? Number(startDate.slice(0, 4)) : yearFromLabel;
  add("conference_editions", "year", year, startDate ? candidates.find((c) => c.field === "start_date")!.confidence : CONFIDENCE.title, startDate ? "Start date" : "Edition name");
  add("conference_editions", "edition_url", pageUrl, 1, "The page that was checked");

  // Deadlines: a keyword line followed closely by a date.
  for (const line of text.split("\n")) {
    if (line.length > 400) continue;
    for (const [code, re] of DEADLINE_RULES) {
      const m = re.exec(line);
      if (!m) continue;
      const after = line.slice(m.index, m.index + 160);
      const d = findDate(after) ?? null;
      if (!d) break;
      let y = d.year;
      if (y == null && startDate) {
        // No year given: the latest date on or before the conference.
        y = Number(startDate.slice(0, 4));
        const candidate = iso(y, d.month, d.day);
        if (candidate && candidate > startDate) y -= 1;
      }
      const due = y == null ? null : iso(y, d.month, d.day);
      if (due) add("deadlines", code, due, CONFIDENCE.deadline, `Page text: “${clean(line, 140)}”`);
      break; // one deadline type per line
    }
  }

  return { title, candidates, jsonLdTypes };
}
