// Legacy column -> database field map (SCRUM-28). Headers are matched after
// lower-casing and dropping punctuation, so "Conference Name", "conference_name"
// and "CONFERENCE NAME:" are the same column. The real CAC sheet's headers
// weren't available when this was written; add aliases here as needed.

export type Field =
  // Conference: stable identity, shared by every year
  | "name"
  | "acronym"
  | "organizer"
  | "website"
  | "description"
  | "audience"
  | "orientation"
  | "centers"
  | "themes"
  // Conference edition: one year's occurrence
  | "year"
  | "dates"
  | "start_date"
  | "end_date"
  | "venue"
  | "location"
  | "city"
  | "region"
  | "country"
  | "format"
  | "edition_url"
  | "registration_cost"
  | "travel_cost"
  | "lodging_cost"
  | "total_cost"
  | "notes"
  | "planning_status"
  | `deadline:${string}`;

export const FIELD_LABELS: Record<string, string> = {
  name: "Conference name",
  acronym: "Acronym",
  organizer: "Organizer",
  website: "Official website",
  description: "Description",
  audience: "Target audience",
  orientation: "Orientation",
  centers: "Centers",
  themes: "Themes",
  year: "Edition year",
  dates: "Edition dates",
  start_date: "Start date",
  end_date: "End date",
  venue: "Venue",
  location: "Location",
  city: "City",
  region: "State / region",
  country: "Country",
  format: "Format",
  edition_url: "Edition web page",
  registration_cost: "Registration cost",
  travel_cost: "Estimated travel cost",
  lodging_cost: "Estimated lodging cost",
  total_cost: "Estimated total cost",
  notes: "Notes",
  planning_status: "Planning status",
};

/** Which table a field lands in, for the mapping table on the page. */
export function fieldTarget(field: Field): "conference" | "edition" | "deadline" | "planning" {
  if (field.startsWith("deadline:")) return "deadline";
  if (field === "planning_status") return "planning";
  return ["name", "acronym", "organizer", "website", "description", "audience", "orientation", "centers", "themes"].includes(field)
    ? "conference"
    : "edition";
}

const ALIASES: Record<Exclude<Field, `deadline:${string}`>, string[]> = {
  name: ["name", "conference", "conference name", "conference title", "event", "event name", "title", "conference event"],
  acronym: ["acronym", "abbreviation", "abbrev", "short name"],
  organizer: ["organizer", "organiser", "organizers", "host", "hosted by", "host organization", "sponsor", "sponsoring organization", "organization", "society", "organizing body"],
  website: ["website", "web site", "url", "link", "conference website", "conference url", "conference link", "homepage", "official website", "site"],
  description: ["description", "about", "summary", "overview"],
  audience: ["audience", "target audience", "attendees"],
  orientation: ["orientation", "type", "conference type", "academic industry"],
  centers: ["center", "centers", "centre", "centres", "research center", "center association", "relevant center", "relevant centers"],
  themes: ["theme", "themes", "category", "categories", "field", "fields", "field of interest", "fields of interest", "topic", "topics", "area", "areas", "research area", "research areas", "focus", "focus area"],
  year: ["year", "edition year", "conference year", "edition"],
  dates: ["dates", "date", "conference dates", "conference date", "event dates", "event date", "when"],
  start_date: ["start", "start date", "begin", "begin date", "from", "first day"],
  end_date: ["end", "end date", "to", "last day"],
  venue: ["venue", "facility"],
  location: ["location", "place", "where", "city state", "city state country"],
  city: ["city"],
  region: ["state", "region", "state province", "province"],
  country: ["country"],
  format: ["format", "modality", "mode", "delivery", "attendance mode", "in person virtual"],
  edition_url: ["edition url", "edition website", "event url", "event website", "this year url", "program url"],
  registration_cost: ["registration fee", "registration fees", "registration cost", "registration", "fee", "fees", "cost", "price", "registration price"],
  travel_cost: ["travel", "travel cost", "estimated travel", "estimated travel cost", "airfare", "airfare mileage"],
  lodging_cost: ["lodging", "lodging cost", "hotel cost", "estimated lodging", "estimated lodging cost"],
  total_cost: ["total", "total cost", "estimated cost", "estimated total", "estimated total cost", "budget"],
  notes: ["notes", "note", "comments", "comment", "remarks", "additional info", "additional information"],
  planning_status: ["status", "planning status", "attended", "attendance", "previously attended", "attended before", "decision"],
};

// Common deadline headings -> seeded deadline_types codes. Headings that match
// a deadline type's own label or code also work, including types admins add.
const DEADLINE_ALIASES: Record<string, string[]> = {
  final_registration: ["registration deadline", "registration due", "registration due date", "registration fee due date", "registration close", "registration closes"],
  early_registration: ["early registration", "early registration deadline", "early bird", "early bird deadline", "early bird registration"],
  call_for_papers: ["submission deadline", "paper deadline", "paper submission", "paper submission deadline", "research submission", "research submission deadline", "call for papers", "cfp", "cfp deadline"],
  abstract_submission: ["abstract deadline", "abstract due", "abstract submission", "abstract submission deadline", "poster submission", "poster deadline"],
  speaking_proposal: ["lecturer submission", "speaker proposal", "speaking proposal", "presentation proposal", "proposal deadline"],
  hotel: ["hotel deadline", "hotel booking", "hotel booking deadline", "hotel cutoff"],
  internal_travel_approval: ["travel approval", "internal travel approval", "travel request deadline"],
};

export function headerKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|of)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type ColumnMap = { index: number; header: string; field: Field | null; duplicateOf?: number }[];

export function mapColumns(headers: string[], deadlineTypes: { code: string; label: string }[]): ColumnMap {
  const lookup = new Map<string, Field>();
  for (const [field, aliases] of Object.entries(ALIASES)) for (const a of aliases) lookup.set(headerKey(a), field as Field);
  const knownCodes = new Set(deadlineTypes.map((t) => t.code));
  for (const [code, aliases] of Object.entries(DEADLINE_ALIASES)) {
    if (knownCodes.has(code)) for (const a of aliases) lookup.set(headerKey(a), `deadline:${code}`);
  }
  for (const t of deadlineTypes) {
    lookup.set(headerKey(t.code), `deadline:${t.code}`);
    lookup.set(headerKey(t.label), `deadline:${t.code}`);
    lookup.set(headerKey(`${t.label} deadline`), `deadline:${t.code}`);
  }

  const seen = new Map<Field, number>();
  return headers.map((header, index) => {
    const key = headerKey(header);
    // "Abstract Submission Date" -> abstract_submission, but "Registration Date" must not become the fee.
    const loose = lookup.get(key.replace(/ (deadline|date|due)$/, ""));
    const field = key ? (lookup.get(key) ?? (loose?.startsWith("deadline:") ? loose : null)) : null;
    if (field && seen.has(field)) return { index, header, field: null, duplicateOf: seen.get(field) };
    if (field) seen.set(field, index);
    return { index, header, field };
  });
}
