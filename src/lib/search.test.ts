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
