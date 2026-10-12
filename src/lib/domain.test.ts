import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntil, todayIso } from "./domain.ts";

test("today is the date in US Eastern time, not UTC", () => {
  // 9:30 pm on Oct 11 in Atlanta is already Oct 12 in UTC.
  const evening = new Date("2026-10-12T01:30:00Z");
  assert.equal(todayIso(evening), "2026-10-11");
  assert.equal(daysUntil("2026-10-11", evening), 0);
  assert.equal(daysUntil("2026-10-12", evening), 1);
  // Winter (EST, UTC-5) too.
  assert.equal(todayIso(new Date("2026-01-15T04:59:00Z")), "2026-01-14");
  assert.equal(todayIso(new Date("2026-01-15T05:00:00Z")), "2026-01-15");
});
