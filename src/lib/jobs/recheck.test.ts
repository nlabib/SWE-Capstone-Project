import { test } from "node:test";
import assert from "node:assert/strict";
import { pickDue, RECHECK_AFTER_DAYS } from "./recheck.ts";

const conf = (id: string, name: string, website: string | null = `https://${id}.example.org`) => ({ id, name, official_website: website });

test("recheck picks never-checked sites first, then the oldest checks, and skips recent or waiting ones (SCRUM-41)", () => {
  const today = "2026-10-07";
  const conferences = [
    conf("a", "Alpha"),
    conf("b", "Beta"),
    conf("c", "Gamma"),
    conf("d", "Delta"),
    conf("e", "Epsilon", null),
    conf("f", "Phi", "  "),
  ];
  const submissions = [
    { conference_id: "a", status: "superseded", created_at: "2026-08-01T11:00:00Z" }, // old check, due
    { conference_id: "a", status: "approved", created_at: "2026-07-01T11:00:00Z" },
    { conference_id: "b", status: "superseded", created_at: "2026-10-01T11:00:00Z" }, // checked last week
    { conference_id: "c", status: "pending", created_at: "2026-06-01T11:00:00Z" }, // waiting on a reviewer
    { conference_id: null, status: "pending", created_at: "2026-10-01T11:00:00Z" },
  ];
  assert.deepEqual(
    pickDue(conferences, submissions, today).map((c) => c.id),
    ["d", "a"],
  );
  assert.deepEqual(pickDue(conferences, submissions, today, 1).map((c) => c.id), ["d"]);

  // Exactly at the cutoff counts as recent; one day older is due.
  const edge = (date: string) => pickDue([conf("x", "X")], [{ conference_id: "x", status: "superseded", created_at: `${date}T00:00:00Z` }], today);
  assert.equal(RECHECK_AFTER_DAYS, 30);
  assert.equal(edge("2026-09-07").length, 0);
  assert.equal(edge("2026-09-06").length, 1);
});
