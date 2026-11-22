// Deciding whether a checked page belongs to a catalog conference by its web
// address. Many conferences share one host (conf.researchr.org, eventbrite,
// a university's events pages), so the host alone isn't enough: the page must
// sit under the conference's own recorded website.

/** Hosts that serve pages for many unrelated conferences. */
const SHARED_HOSTS = [
  "conf.researchr.org",
  "researchr.org",
  "eventbrite.com",
  "easychair.org",
  "sites.google.com",
  "meetup.com",
  "lu.ma",
  "swoogo.com",
  "kennesaw.edu",
  "gatech.edu",
];

function parts(raw: string): { host: string; path: string } | null {
  try {
    const u = new URL(raw);
    const path = u.pathname.replace(/\/+$/, "").toLowerCase();
    return { host: u.hostname.toLowerCase().replace(/^www\./, ""), path };
  } catch {
    return null;
  }
}

export function isSharedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return SHARED_HOSTS.some((s) => h === s || h.endsWith(`.${s}`));
}

/**
 * Which of the conferences recorded on the page's host the page belongs to:
 * the one whose website path is the longest prefix of the page's path.
 * A website at the root of a shared host never matches, and a tie is no match.
 * Failing that, the only conference on a host that isn't shared.
 */
export function pickByWebsite<T extends { id: string; official_website: string | null }>(
  pageUrl: string,
  conferences: T[],
): string | null {
  const page = parts(pageUrl);
  if (!page) return null;
  let best: { id: string; len: number } | null = null;
  let tie = false;
  for (const c of conferences) {
    const site = c.official_website ? parts(c.official_website) : null;
    if (!site || site.host !== page.host) continue;
    if (site.path === "" && isSharedHost(page.host)) continue;
    const under = site.path === "" || page.path === site.path || page.path.startsWith(`${site.path}/`);
    if (!under) continue;
    if (!best || site.path.length > best.len) {
      best = { id: c.id, len: site.path.length };
      tie = false;
    } else if (site.path.length === best.len) {
      tie = true;
    }
  }
  if (best && !tie) return best.id;
  // A conference's own domain (levelzeroconference.com) still matches from
  // any page on it, as long as it's the only conference recorded there.
  const onHost = conferences.filter((c) => c.official_website && parts(c.official_website)?.host === page.host);
  if (onHost.length === 1 && !isSharedHost(page.host)) return onHost[0].id;
  return null;
}
