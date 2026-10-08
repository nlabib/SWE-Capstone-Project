import { test } from "node:test";
import assert from "node:assert/strict";
import { codeFromLabel, isLookupList, parseReminderDays, parseWeight, passwordProblem } from "./lists.ts";

test("codeFromLabel makes stable snake_case codes", () => {
  assert.equal(codeFromLabel("Abstract due"), "abstract_due");
  assert.equal(codeFromLabel("  Camera-ready / Final  "), "camera_ready_final");
  assert.equal(codeFromLabel("Café Registration"), "cafe_registration");
  assert.equal(codeFromLabel("!!!"), "");
});

test("isLookupList only accepts editable lists", () => {
  assert.ok(isLookupList("themes"));
  assert.ok(isLookupList("deadline_types"));
  assert.ok(!isLookupList("profiles"));
  assert.ok(!isLookupList("toString"));
});

test("passwordProblem enforces length and matching", () => {
  assert.match(passwordProblem("short", "short") ?? "", /at least 8/);
  assert.match(passwordProblem("longenough1", "different1") ?? "", /don't match/);
  assert.equal(passwordProblem("longenough1", "longenough1"), null);
});

test("reminder days are whole days, largest first, no repeats", () => {
  assert.deepEqual(parseReminderDays("30, 90 60,30"), [90, 60, 30]);
  assert.deepEqual(parseReminderDays("7"), [7]);
  assert.equal(parseReminderDays(""), null);
  assert.equal(parseReminderDays("0, 30"), null);
  assert.equal(parseReminderDays("400"), null);
  assert.equal(parseReminderDays("two weeks"), null);
});

test("criterion weights are blank until set, then 0 to 100", () => {
  assert.equal(parseWeight(" "), null);
  assert.equal(parseWeight("2.5"), 2.5);
  assert.equal(parseWeight("-1"), "invalid");
  assert.equal(parseWeight("lots"), "invalid");
});
