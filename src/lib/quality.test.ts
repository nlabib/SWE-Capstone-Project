import { test } from "node:test";
import assert from "node:assert/strict";
import { qualityWarnings, type QualityInput } from "./quality.ts";

const clean: QualityInput = {
  status: "verified",
  organizer: "IEEE Computer Society",
  checks: { organizer_legit: "pass", indexing_valid: "pass" },
  edition: {
    indexing: ["scopus"],
    indexingVerified: true,
    publicationCharge: 200,
    scheduleChangeCount: 0,
    deadlines: { full_paper_submission: "2027-01-10", acceptance_notification: "2027-03-01" },
  },
  latestAttendAgain: "yes",
};
const codes = (i: QualityInput) => qualityWarnings(i).map((w) => w.code);

test("a well-documented conference raises no warnings", () => {
  assert.deepEqual(codes(clean), []);
});

test("each sponsor warning fires on its rule", () => {
  const e = clean.edition!;
  assert.deepEqual(codes({ ...clean, status: "blacklisted" }), ["blacklisted"]);
  assert.deepEqual(
    codes({ ...clean, edition: { ...e, deadlines: { abstract_submission: "2027-01-10", acceptance_notification: "2027-01-24" } } }),
    ["short_review"],
  );
  assert.deepEqual(codes({ ...clean, organizer: " " }), ["unclear_organizer"]);
  assert.deepEqual(codes({ ...clean, edition: { ...e, indexingVerified: false } }), ["unverified_indexing"]);
  assert.deepEqual(codes({ ...clean, edition: { ...e, publicationCharge: 1500 } }), ["excessive_charges"]);
  assert.deepEqual(codes({ ...clean, edition: { ...e, scheduleChangeCount: 2 } }), ["repeated_changes"]);
  assert.deepEqual(codes({ ...clean, latestAttendAgain: "no" }), ["poor_history"]);
  assert.deepEqual(codes({ ...clean, checks: { previous_editions_ok: "fail", organizer_legit: "pass" } }), ["poor_history"]);
});

test("only blacklisted is blocking, and a 28-day review is fine", () => {
  const w = qualityWarnings({
    ...clean,
    status: "blacklisted",
    edition: { ...clean.edition!, deadlines: { full_paper_submission: "2027-01-01", acceptance_notification: "2027-01-29" } },
  });
  assert.deepEqual(w.map((x) => [x.code, x.blocking]), [["blacklisted", true]]);
});
