// Duplicate detection for new conferences (SDS 4.3, SCRUM-34): compare the
// normalized name, acronym and official domain before creating a new one.

export type ExistingConference = { id: string; name: string; acronym: string | null; official_domain: string | null };
export type DuplicateMatch = { id: string; name: string; reason: string };

const STOP = new Set(["the", "a", "an", "of", "on", "and", "for", "in", "annual", "international", "conference", "symposium", "workshop"]);

/** "The 12th Int'l Conference on AI & Data" -> "ai data": the words that tell conferences apart. */
export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b\d+(st|nd|rd|th)\b/g, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/int['’]?l\b/g, "international")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ");
}

export function domainKey(urlOrDomain: string | null | undefined): string | null {
  if (!urlOrDomain) return null;
  try {
    const host = urlOrDomain.includes("://") ? new URL(urlOrDomain).hostname : urlOrDomain;
    return host.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function findDuplicates(
  candidate: { name: string; acronym?: string | null; website?: string | null },
  existing: ExistingConference[],
  excludeId?: string,
): DuplicateMatch[] {
  const key = nameKey(candidate.name);
  const acronym = candidate.acronym?.trim().toLowerCase() || null;
  const domain = domainKey(candidate.website);
  const out: DuplicateMatch[] = [];
  for (const c of existing) {
    if (c.id === excludeId) continue;
    const reasons: string[] = [];
    if (domain && domainKey(c.official_domain) === domain) reasons.push("same website");
    if (key && nameKey(c.name) === key) reasons.push("same name");
    if (acronym && c.acronym?.trim().toLowerCase() === acronym) reasons.push("same acronym");
    if (reasons.length) out.push({ id: c.id, name: c.name, reason: reasons.join(", ") });
  }
  return out;
}
