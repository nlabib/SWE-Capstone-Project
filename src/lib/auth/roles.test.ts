import { test } from "node:test";
import assert from "node:assert/strict";
import { can, isRole, safeNextPath } from "./roles.ts";

test("admin can do everything", () => {
  assert.ok(can("admin", "catalog:edit"));
  assert.ok(can("admin", "admin:manage"));
  assert.ok(can("admin", "outcomes:submit"));
});

test("contributor can recommend and submit, but not edit or administer", () => {
  assert.ok(can("contributor", "conference:recommend"));
  assert.ok(can("contributor", "outcomes:submit"));
  assert.ok(can("contributor", "followups:submit"));
  assert.ok(!can("contributor", "catalog:edit"));
  assert.ok(!can("contributor", "extraction:review"));
  assert.ok(!can("contributor", "admin:manage"));
});

test("viewer can only read", () => {
  assert.ok(can("viewer", "catalog:read"));
  assert.ok(!can("viewer", "conference:recommend"));
  assert.ok(!can("viewer", "outcomes:submit"));
});

test("sponsor roles get their own slice", () => {
  assert.ok(can("research_office", "quality:verify"));
  assert.ok(can("research_office", "catalog:edit"));
  assert.ok(!can("research_office", "planning:edit"));
  assert.ok(can("coordinator", "participation:approve"));
  assert.ok(can("coordinator", "planning:edit"));
  assert.ok(!can("coordinator", "quality:verify"));
  assert.ok(can("finance", "planning:edit"));
  assert.ok(can("finance", "funding:manage"));
  assert.ok(!can("finance", "catalog:edit"));
  assert.ok(can("supervisor", "evaluation:edit"));
  assert.ok(!can("supervisor", "participation:approve"));
  assert.ok(!can("viewer", "participation:request"));
  assert.ok(!can("coordinator", "admin:manage"));
});

test("no role means no access", () => {
  assert.ok(!can(null, "catalog:read"));
  assert.ok(!can(undefined, "catalog:read"));
});

test("isRole only accepts known roles", () => {
  assert.ok(isRole("admin"));
  assert.ok(!isRole("superuser"));
  assert.ok(!isRole(undefined));
});

test("safeNextPath keeps redirects on this site", () => {
  assert.equal(safeNextPath("/catalog?x=1"), "/catalog?x=1");
  assert.equal(safeNextPath("https://evil.example"), "/");
  assert.equal(safeNextPath("//evil.example"), "/");
  assert.equal(safeNextPath("/\\evil.example"), "/");
  assert.equal(safeNextPath("/\t/evil.example"), "/");
  assert.equal(safeNextPath("/\n/evil.example"), "/");
  assert.equal(safeNextPath("/catalog\\..\\x"), "/");
  assert.equal(safeNextPath(null), "/");
});
