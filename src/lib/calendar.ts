import type { CalendarEvent } from "./ics";

// What goes in a calendar (FR-29): conference dates and deadlines, for one
// scope. Shared by the signed-in download and the subscription feed, so both
// show the same events. Scope is "all", "mine" (editions the person is going
// to) or a center code.

export interface CalendarDeadline {
  id: string;
  editionId: string;
  dueDate: string;
  type: string;
  center: string | null;
  completed: boolean;
  conferenceId: string;
  name: string;
  acronym: string | null;
  year: number;
  /** Centers interested in the conference, for deadlines meant for all centers. */
  conferenceCenters?: string[];
}

export interface CalendarEdition {
  id: string;
  year: number;
  start: string;
  end: string | null;
  place: string | null;
  url: string | null;
  conferenceId: string;
  name: string;
  acronym: string | null;
  centers: string[];
}

export interface CalendarEntries {
  deadlines: CalendarDeadline[];
  editions: CalendarEdition[];
  /** Editions the calendar's owner is going to. */
  mine: Set<string>;
}

export function calendarName(scope: string) {
  const label = scope === "all" ? "All" : scope === "mine" ? "Mine" : scope;
  return `CCSE conferences (${label})`;
}

export function calendarEvents({ deadlines, editions, mine }: CalendarEntries, scope: string, origin: string): CalendarEvent[] {
  const editionCenters = new Map(editions.map((e) => [e.id, e.centers]));
  // An edition without dates has no calendar event, so an all-centers
  // deadline falls back to the conference's own centers.
  const wanted = (editionId: string, center?: string | null, conferenceCenters?: string[]) =>
    scope === "all" ||
    (scope === "mine"
      ? mine.has(editionId)
      : center
        ? center === scope
        : (conferenceCenters ?? editionCenters.get(editionId) ?? []).includes(scope));
  return [
    ...editions
      .filter((e) => wanted(e.id))
      .map((e) => ({
        uid: `edition-${e.id}`,
        title: `${e.acronym || e.name} ${e.year}`,
        start: e.start,
        end: e.end,
        description: [e.name, e.place].filter(Boolean).join("\n"),
        url: e.url ?? `${origin}/catalog/${e.conferenceId}`,
      })),
    ...deadlines
      .filter((d) => wanted(d.editionId, d.center, d.conferenceCenters))
      .map((d) => ({
        uid: `deadline-${d.id}`,
        title: `${d.type}: ${d.acronym || d.name} ${d.year}${d.completed ? " (done)" : ""}`,
        start: d.dueDate,
        description: d.center ? `For ${d.center}` : "For all centers",
        url: `${origin}/catalog/${d.conferenceId}`,
      })),
  ];
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((r): r is Row => !!r && typeof r === "object") : []);

/** Shape the JSON public.calendar_feed() returns. */
export function entriesFromFeed(json: unknown): CalendarEntries {
  const feed = (json && typeof json === "object" ? json : {}) as Row;
  return {
    deadlines: rows(feed.deadlines)
      .filter((d) => str(d.id) && str(d.due_date))
      .map((d) => ({
        id: d.id as string,
        editionId: String(d.edition_id),
        dueDate: d.due_date as string,
        type: str(d.type) ?? "Deadline",
        center: str(d.center),
        completed: d.completed === true,
        conferenceId: String(d.conference_id),
        name: str(d.name) ?? "Conference",
        acronym: str(d.acronym),
        year: Number(d.year),
        conferenceCenters: Array.isArray(d.centers) ? d.centers.filter((c): c is string => typeof c === "string") : undefined,
      })),
    editions: rows(feed.editions)
      .filter((e) => str(e.id) && str(e.start_date))
      .map((e) => ({
        id: e.id as string,
        year: Number(e.year),
        start: e.start_date as string,
        end: str(e.end_date),
        place: [str(e.city), str(e.country)].filter(Boolean).join(", ") || null,
        url: str(e.edition_url),
        conferenceId: String(e.conference_id),
        name: str(e.name) ?? "Conference",
        acronym: str(e.acronym),
        centers: Array.isArray(e.centers) ? e.centers.filter((c): c is string => typeof c === "string") : [],
      })),
    mine: new Set(Array.isArray(feed.mine) ? feed.mine.filter((id): id is string => typeof id === "string") : []),
  };
}
