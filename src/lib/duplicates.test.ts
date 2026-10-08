import { test } from "node:test";
import assert from "node:assert/strict";
import { domainKey, findDuplicates, nameKey } from "./duplicates.ts";

test("names compare on the words that matter", () => {
  assert.equal(nameKey("The 12th Int'l Conference on AI & Data 2027"), "ai data");
  assert.equal(nameKey("International Conference on Software Engineering"), nameKey("Conference on Software Engineering (international)"));
  assert.notEqual(nameKey("Software Engineering"), nameKey("Software Testing"));
});

test("domains ignore www and paths", () => {
  assert.equal(domainKey("https://www.icse-conferences.org/2027/"), "icse-conferences.org");
  assert.equal(domainKey("icse-conferences.org"), "icse-conferences.org");
  assert.equal(domainKey(null), null);
});

test("duplicates are found by website, name or acronym, never against itself", () => {
  const existing = [
    { id: "1", name: "International Conference on Software Engineering", acronym: "ICSE", official_domain: "icse-conferences.org" },
    { id: "2", name: "Grace Hopper Celebration", acronym: "GHC", official_domain: "ghc.anitab.org" },
  ];
  assert.deepEqual(findDuplicates({ name: "ICSE", acronym: "icse", website: "https://www.icse-conferences.org" }, existing), [
    { id: "1", name: "International Conference on Software Engineering", reason: "same website, same acronym" },
  ]);
  assert.deepEqual(findDuplicates({ name: "The Grace Hopper Celebration 2027" }, existing).map((d) => d.id), ["2"]);
  assert.deepEqual(findDuplicates({ name: "Grace Hopper Celebration" }, existing, "2"), []);
  assert.deepEqual(findDuplicates({ name: "Brand New Summit", website: "https://new.example.org" }, existing), []);
});
