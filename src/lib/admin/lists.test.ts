import { test } from "node:test";
import assert from "node:assert/strict";
import { codeFromLabel, isLookupList, passwordProblem } from "./lists.ts";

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
