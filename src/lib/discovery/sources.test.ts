import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDiscoveryQuery, criteriaFromParams, markHits } from "./search.ts";
import { LISTING_SOURCES, listingSiteOf, listingSitesFilter } from "./sources.ts";

test("the sponsor's five listing pages are all linked", () => {
  const hrefs = LISTING_SOURCES.flatMap((s) => s.pages.map((p) => p.href));
  assert.equal(hrefs.length, 5);
  for (const h of hrefs) assert.ok(listingSiteOf(h), h);
});

test("listing pages are told apart from conference websites", () => {
  assert.equal(listingSiteOf("https://www.allconferencealert.net/usa/software-engineering"), "allconferencealert.net");
  assert.equal(listingSiteOf("https://dev.events/conferences/ai-summit-ny"), "dev.events");
  assert.equal(listingSiteOf("https://www.allconferencealert.com/hawaii/software-engineering"), "allconferencealert.com");
  assert.equal(listingSiteOf("https://conf.icse.org/2027"), null);
  assert.equal(listingSiteOf("https://notdev.events.example.org"), null);
  assert.equal(listingSiteOf("not a url"), null);
});

test("a listings-only search is limited to the recommended sites", () => {
  const c = criteriaFromParams({ theme: "Software Engineering", year: "2027", src: "listings" });
  assert.equal(c.listingsOnly, true);
  const q = buildDiscoveryQuery(c);
  assert.ok(q.endsWith(listingSitesFilter()), q);
  assert.doesNotMatch(q, /call for papers/);
  assert.match(listingSitesFilter(), /^\(site:dev\.events OR site:allconferencealert\.net OR site:internationalconferencealerts\.com\)$/);
  assert.equal(criteriaFromParams({ theme: "x" }).listingsOnly, false);
});

test("search hits on listing sites are marked", () => {
  const [listing, own] = markHits(
    [
      { title: "SE conferences", url: "https://allconferencealert.net/usa/software-engineering", snippet: null },
      { title: "ICSE", url: "https://conf.icse.org/2027", snippet: null },
    ],
    [],
    [],
  );
  assert.equal(listing.listingSite, "allconferencealert.net");
  assert.equal(own.listingSite, null);
});
