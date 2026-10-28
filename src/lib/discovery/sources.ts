// Conference listing sites the sponsor recommended (Robin Moss, 2026-10-28).
// They list many events, but a listing is a lead, not a source of record:
// their pages describe the event second-hand, and some of these sites also
// list low-quality or predatory events. So the app only links to them and can
// limit the theme search to them. It never scrapes them, and their pages
// can't go to the review queue: people follow a listing to the conference's
// own website and submit that, which the reviewer then checks as usual.

export interface ListingSource {
  name: string;
  /** Host the site's pages live on, without "www.". */
  host: string;
  /** The pages Robin sent, as starting points. */
  pages: { label: string; href: string }[];
  /** How far to trust a listing from this site, shown next to its links. */
  note: string;
}

export const LISTING_SOURCES: ListingSource[] = [
  {
    name: "dev.events",
    host: "dev.events",
    pages: [{ label: "Data science, US", href: "https://dev.events/NA/US/datascience" }],
    note: "Developer and industry events. Many entries link straight to the official site.",
  },
  {
    name: "All Conference Alert",
    host: "allconferencealert.net",
    pages: [
      { label: "Software engineering, US", href: "https://allconferencealert.net/usa/software-engineering" },
      { label: "Information technology, US", href: "https://allconferencealert.net/usa/information-technology" },
      { label: "Computer science and engineering", href: "https://allconferencealert.net/topics/computer-science-engineering" },
    ],
    note: "Broad academic listings. Check the organizer and indexing claims carefully.",
  },
  {
    name: "International Conference Alerts",
    host: "internationalconferencealerts.com",
    pages: [
      { label: "Software engineering, US", href: "https://internationalconferencealerts.com/software-engineering/united-states" },
    ],
    note: "Broad academic listings. Check the organizer and indexing claims carefully.",
  },
];

/** Hosts whose pages are listings, not a conference's own website. */
const LISTING_HOSTS = [
  ...LISTING_SOURCES.map((s) => s.host),
  // Sister sites of the ones above that often show up in search results.
  "allconferencealert.com",
  "conferencealerts.co.in",
];

function hostOf(raw: string): string | null {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The listing site a URL belongs to, or null when it's some other site. */
export function listingSiteOf(raw: string): string | null {
  const host = hostOf(raw);
  if (!host) return null;
  return LISTING_HOSTS.find((h) => host === h || host.endsWith(`.${h}`)) ?? null;
}

/** Search operator that limits a web search to the recommended sites. */
export function listingSitesFilter(): string {
  return `(${LISTING_SOURCES.map((s) => `site:${s.host}`).join(" OR ")})`;
}

export const LISTING_PAGE_MESSAGE =
  "That's a conference listing site, not the conference's own website. Open the listing, follow it to the official site, and submit that address instead.";
