import { test } from "node:test";
import assert from "node:assert/strict";
import { isSharedHost, pickByWebsite } from "./domain-match.ts";

const cascon = { id: "cascon", official_website: "https://conf.researchr.org/home/cascon-2025" };
const swebok = { id: "swebok", official_website: "https://conf.researchr.org/home/icse-2026/swebok-2026" };
const levelZero = { id: "lz", official_website: "https://levelzeroconference.com/" };
const ksuA = { id: "a", official_website: "https://www.kennesaw.edu/conferences/index.php" };
const ksuB = { id: "b", official_website: "https://campus.kennesaw.edu/offices-services/research/symposium/" };

test("a page on a shared host only matches the conference it sits under", () => {
  assert.equal(pickByWebsite("https://conf.researchr.org/home/icse-2027", [cascon, swebok]), null);
  assert.equal(pickByWebsite("https://conf.researchr.org/home/cascon-2025/program", [cascon, swebok]), "cascon");
  assert.equal(pickByWebsite("https://conf.researchr.org/home/icse-2026/swebok-2026", [cascon, swebok]), "swebok");
  // Only one conference on the host, but it's shared: still no match.
  assert.equal(pickByWebsite("https://conf.researchr.org/home/icse-2027", [cascon]), null);
});

test("a conference's own domain matches from any page on it", () => {
  assert.equal(pickByWebsite("https://levelzeroconference.com/agenda", [levelZero]), "lz");
  assert.equal(pickByWebsite("https://www.levelzeroconference.com/", [levelZero]), "lz");
});

test("the longest matching website wins, and other hosts never match", () => {
  const root = { id: "root", official_website: "https://example.org/" };
  const sub = { id: "sub", official_website: "https://example.org/conf" };
  assert.equal(pickByWebsite("https://example.org/conf/2027", [root, sub]), "sub");
  assert.equal(pickByWebsite("https://example.org/other", [root, sub]), "root");
  assert.equal(pickByWebsite("https://www.kennesaw.edu/news", [ksuA, ksuB]), null);
  assert.equal(pickByWebsite("https://other.org/conf", [sub]), null);
  assert.equal(pickByWebsite("not a url", [sub]), null);
});

test("shared hosts include subdomains", () => {
  assert.ok(isSharedHost("calendar.gatech.edu"));
  assert.ok(isSharedHost("www.eventbrite.com"));
  assert.ok(!isSharedHost("neurips.cc"));
});
