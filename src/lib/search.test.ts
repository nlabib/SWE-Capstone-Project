import { test } from "node:test";
import assert from "node:assert/strict";
import { matchConference, parseSearch, type SearchConference, type SearchEdition } from "./search.ts";

const edition: SearchEdition = {
  id: "e1",
  year: 2027,
  startDate: "2027-06-10",
  endDate: "2027-06-12",
  city: "Atlanta",
  country: "USA",
  format: "hybrid",
  indexing: ["scopus", "ieee_xplore"],
  indexingVerified: true,
  publicationType: "proceedings",
  eligibility: ["student", "faculty"],
  supportAvailable: true,
  minFee: 450,
  deadlines: [{ type: "full_paper_submission", date: "2027-02-01" }],
};
const conf: SearchConference = {
  id: "c1",
  name: "Southeast Conference on Cybersecurity",
  acronym: "SECYB",
  description: null,
  keywords: ["intrusion detection"],
  themeIds: ["t-cyber"],
  centers: ["CAC"],
  status: "verified",
  qualityTier: "b",
  editions: [edition],
};

test("parseSearch reads params and drops junk", () => {
  const s = parseSearch({ q: " cyber ", maxFee: "abc", dateFrom: "2027-1-1", online: "1", tier: "a" });
  assert.equal(s.q, "cyber");
  assert.equal(s.maxFee, undefined);
  assert.equal(s.dateFrom, undefined);
  assert.equal(s.onlineOnly, true);
  assert.equal(s.minTier, "a");
});

test("conference-level filters", () => {
  assert.ok(matchConference(conf, { q: "intrusion" }).match);
  assert.ok(matchConference(conf, { theme: "t-cyber", center: "CAC", minTier: "c" }).match);
  assert.ok(!matchConference(conf, { minTier: "a" }).match);
  assert.ok(!matchConference(conf, { center: "CDSA" }).match);
});

test("blacklisted conferences are hidden unless asked for", () => {
  const bad = { ...conf, status: "blacklisted" as const };
  assert.ok(!matchConference(bad, {}).match);
  assert.ok(matchConference(bad, { includeBlacklisted: true }).match);
});

test("edition-level filters must all hold for the same edition", () => {
  const ok = matchConference(conf, {
    deadlineFrom: "2027-01-15",
    deadlineTo: "2027-02-15",
    location: "atlanta",
    onlineOnly: true,
    maxFee: 500,
    indexing: "scopus",
    eligibility: "student",
    publicationType: "proceedings",
    fundedOnly: true,
    dateFrom: "2027-06-01",
    dateTo: "2027-06-30",
  });
  assert.equal(ok.edition?.id, "e1");
  assert.ok(!matchConference(conf, { maxFee: 400 }).match);
  assert.ok(!matchConference(conf, { indexing: "wos" }).match);
  assert.ok(!matchConference(conf, { deadlineTo: "2027-01-01" }).match);
  assert.ok(!matchConference({ ...conf, editions: [{ ...edition, format: "in_person" }] }, { onlineOnly: true }).match);
});

// SCRUM-99: catalog sorting.
import { nextSort, parseSort, sortResults, type CatalogSort } from "./search.ts";

type Row = {
  c: { name: string; status: SearchConference["status"] };
  edition: { year: number; startDate: string | null; minFee: number | null } | null;
};
const row = (name: string, status: Row["c"]["status"], edition: Row["edition"]): Row => ({ c: { name, status }, edition });
const rows: Row[] = [
  row("Beta Summit", "approved", { year: 2027, startDate: "2027-03-01", minFee: 300 }),
  row("alpha Forum", "proposed", { year: 2027, startDate: null, minFee: null }),
  row("Gamma Expo", "blacklisted", null),
  row("Delta Days", "verified", { year: 2026, startDate: "2026-11-05", minFee: 900 }),
];
const names = (sort: CatalogSort) => sortResults(rows, sort).map((r) => r.c.name);

test("parseSort defaults to name A-Z and ignores unknown columns", () => {
  assert.deepEqual(parseSort({}), { key: "name", dir: "asc" });
  assert.deepEqual(parseSort({ sort: "bogus", dir: "desc" }), { key: "name", dir: "asc" });
  assert.deepEqual(parseSort({ sort: "fee", dir: "desc" }), { key: "fee", dir: "desc" });
  assert.deepEqual(parseSort({ sort: "date", dir: "sideways" }), { key: "date", dir: "asc" });
});

test("nextSort flips the same column and starts a new one ascending", () => {
  assert.deepEqual(nextSort({ key: "fee", dir: "asc" }, "fee"), { key: "fee", dir: "desc" });
  assert.deepEqual(nextSort({ key: "fee", dir: "desc" }, "fee"), { key: "fee", dir: "asc" });
  assert.deepEqual(nextSort({ key: "fee", dir: "desc" }, "date"), { key: "date", dir: "asc" });
});

test("sortResults sorts names case-insensitively both ways", () => {
  assert.deepEqual(names({ key: "name", dir: "asc" }), ["alpha Forum", "Beta Summit", "Delta Days", "Gamma Expo"]);
  assert.deepEqual(names({ key: "name", dir: "desc" }), ["Gamma Expo", "Delta Days", "Beta Summit", "alpha Forum"]);
});

test("sortResults puts missing dates and fees last in either direction", () => {
  // An undated 2027 edition sorts after dated 2027 ones; no edition goes last.
  assert.deepEqual(names({ key: "date", dir: "asc" }), ["Delta Days", "Beta Summit", "alpha Forum", "Gamma Expo"]);
  assert.deepEqual(names({ key: "date", dir: "desc" }), ["alpha Forum", "Beta Summit", "Delta Days", "Gamma Expo"]);
  assert.deepEqual(names({ key: "fee", dir: "asc" }), ["Beta Summit", "Delta Days", "alpha Forum", "Gamma Expo"]);
  assert.deepEqual(names({ key: "fee", dir: "desc" }), ["Delta Days", "Beta Summit", "alpha Forum", "Gamma Expo"]);
});

test("sortResults orders status by lifecycle and leaves the input untouched", () => {
  const before = rows.map((r) => r.c.name);
  assert.deepEqual(names({ key: "status", dir: "asc" }), ["alpha Forum", "Delta Days", "Beta Summit", "Gamma Expo"]);
  assert.deepEqual(names({ key: "status", dir: "desc" }), ["Gamma Expo", "Beta Summit", "Delta Days", "alpha Forum"]);
  assert.deepEqual(rows.map((r) => r.c.name), before);
});
