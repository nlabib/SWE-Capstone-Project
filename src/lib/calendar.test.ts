import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarEvents, entriesFromFeed } from "./calendar.ts";

const feed = {
  deadlines: [
    { id: "d1", edition_id: "e1", due_date: "2027-03-01", type: "Camera-Ready Submission", center: "CAC", completed: true, conference_id: "c1", name: "Software Eng", acronym: "ICSE", year: 2027 },
    { id: "d2", edition_id: "e2", due_date: "2027-04-01", type: null, center: null, completed: false, conference_id: "c2", name: "Data Mining", acronym: null, year: 2027 },
    { id: null, due_date: "2027-01-01" },
  ],
  editions: [
    { id: "e1", year: 2027, start_date: "2027-05-10", end_date: "2027-05-14", city: "Rio", country: "Brazil", edition_url: null, conference_id: "c1", name: "Software Eng", acronym: "ICSE", centers: ["CAC"] },
    { id: "e2", year: 2027, start_date: "2027-08-01", end_date: null, city: null, country: null, edition_url: "https://kdd.example", conference_id: "c2", name: "Data Mining", acronym: null, centers: ["CDSA"] },
  ],
  mine: ["e1"],
};

test("the subscription feed shapes calendar_feed() rows and drops broken ones (SCRUM-91)", () => {
  const entries = entriesFromFeed(feed);
  assert.equal(entries.deadlines.length, 2);
  assert.equal(entries.deadlines[1].type, "Deadline");
  assert.equal(entries.editions[0].place, "Rio, Brazil");
  assert.deepEqual([...entries.mine], ["e1"]);
  assert.deepEqual(entriesFromFeed(null), { deadlines: [], editions: [], mine: new Set() });
});

test("scopes pick the same events as the download", () => {
  const entries = entriesFromFeed(feed);
  const uids = (scope: string) => calendarEvents(entries, scope, "https://cipp.example").map((e) => e.uid).sort();
  assert.deepEqual(uids("mine"), ["deadline-d1", "edition-e1"]);
  assert.deepEqual(uids("CDSA"), ["deadline-d2", "edition-e2"]);
  assert.deepEqual(uids("all").length, 4);
  const [edition, done] = calendarEvents(entries, "mine", "https://cipp.example");
  assert.equal(edition.url, "https://cipp.example/catalog/c1");
  assert.equal(done.title, "Camera-Ready Submission: ICSE 2027 (done)");
});

test("an all-centers deadline on an undated edition still shows in its centers' calendars", () => {
  const entries = entriesFromFeed({
    deadlines: [
      { id: "d9", edition_id: "e9", due_date: "2027-02-01", type: "Call for Papers", center: null, completed: false, conference_id: "c9", name: "Undated", acronym: null, year: 2027, centers: ["CAC"] },
    ],
    editions: [],
    mine: [],
  });
  const uids = (scope: string) => calendarEvents(entries, scope, "https://cipp.example").map((e) => e.uid);
  assert.deepEqual(uids("CAC"), ["deadline-d9"]);
  assert.deepEqual(uids("CDSA"), []);
});
