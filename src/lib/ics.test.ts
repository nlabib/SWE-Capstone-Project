import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCalendar, fold } from "./ics.ts";

test("builds all-day events with exclusive end dates and escaped text", () => {
  const ics = buildCalendar(
    "CAC",
    [
      { uid: "d1", title: "ICSE 2027: Camera-Ready, final", start: "2027-03-31" },
      { uid: "e1", title: "ICSE 2027", start: "2027-05-10", end: "2027-05-14", url: "https://example.org/x" },
    ],
    new Date("2026-10-06T12:00:00Z"),
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270331\r\nDTEND;VALUE=DATE:20270401"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20270515"));
  assert.ok(ics.includes("SUMMARY:ICSE 2027: Camera-Ready\\, final"));
  assert.ok(ics.includes("DTSTAMP:20261006T120000Z"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("long lines fold at 75 octets", () => {
  const folded = fold(`SUMMARY:${"x".repeat(200)}`);
  for (const line of folded.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ""), `SUMMARY:${"x".repeat(200)}`);
});
