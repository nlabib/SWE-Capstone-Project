import { test } from "node:test";
import assert from "node:assert/strict";
import { describeChange, formatValue } from "./audit.ts";

test("updates list each changed field with before and after", () => {
  const d = describeChange("UPDATE", {
    start_date: { old: "2027-05-15", new: "2027-05-16" },
    venue: { old: null, new: "Riocentro" },
    updated_at: { old: "x", new: "y" },
  });
  assert.equal(d.title, null);
  assert.deepEqual(d.fields, [
    { field: "Start date", before: "2027-05-15", after: "2027-05-16" },
    { field: "Venue", before: "blank", after: "Riocentro" },
  ]);
});

test("added rows are titled by their name and skip blanks and bookkeeping", () => {
  const d = describeChange("INSERT", { id: "1", name: "ICSE", acronym: "ICSE", notes: null, keywords: [], created_at: "x", is_recurring: true });
  assert.equal(d.title, "ICSE");
  assert.deepEqual(d.fields.map((f) => f.field), ["Acronym", "Is recurring"]);
  assert.equal(describeChange("DELETE", { id: "e", year: 2027 }).title, "2027");
});

test("values read plainly", () => {
  assert.equal(formatValue(null), "blank");
  assert.equal(formatValue(["scopus", "dblp"]), "scopus, dblp");
  assert.equal(formatValue(false), "no");
  assert.equal(formatValue("x".repeat(200)).length, 120);
});
