import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMetrics, metricRows, type MetricsInput } from "./metrics.ts";

const today = new Date("2026-10-06T12:00:00Z");

const input: MetricsInput = {
  editions: [
    { id: "e1", label: "ICSE 2027", year: 2027, startDate: "2026-11-20", blacklisted: false, centers: ["CAC"] },
    { id: "e2", label: "KDD 2027", year: 2027, startDate: "2027-08-01", blacklisted: false, centers: ["CDSA"] },
    { id: "e3", label: "Shady 2027", year: 2027, startDate: "2026-10-20", blacklisted: true, centers: ["CAC"] },
  ],
  deadlines: [
    { dueDate: "2026-10-10", centers: ["CAC"] },
    { dueDate: "2026-10-20", centers: ["CDSA"] },
    { dueDate: "2026-11-01", centers: ["CAC"] },
    { dueDate: "2026-10-01", centers: ["CAC"] },
  ],
  papers: [
    { id: "p1", editionId: "e1", year: 2027, status: "indexed", area: "Software Engineering", centers: ["CAC"] },
    { id: "p2", editionId: "e1", year: 2027, status: "rejected", area: "Software Engineering", centers: ["CAC"] },
    { id: "p3", editionId: "e2", year: 2027, status: "accepted", area: "Data Science", centers: ["CAC", "CDSA"] },
    { id: "p4", editionId: "e2", year: 2027, status: "submitted", area: null, centers: ["CDSA"] },
    { id: "p5", editionId: "e2", year: 2027, status: "planned", area: null, centers: ["CDSA"] },
    { id: "p6", editionId: "e2", year: 2027, status: "withdrawn", submittedOn: "2026-09-01", area: null, centers: ["CDSA"] },
  ],
  planning: [
    { editionId: "e1", year: 2027, center: "CAC", statusCode: "attended", estimatedUsd: 2500, actualUsd: 2000, fundingSourceId: "f1" },
    { editionId: "e2", year: 2027, center: "CDSA", statusCode: "approved", estimatedUsd: 3000, actualUsd: null, fundingSourceId: "f1" },
    { editionId: "e2", year: 2027, center: "CAC", statusCode: "interested", estimatedUsd: 9999, actualUsd: null, fundingSourceId: null },
  ],
  fundingSources: [{ id: "f1", name: "CCSE travel", limit: 10000 }],
  participation: [
    { personId: "u1", editionId: "e2", year: 2027, center: "CAC", memberType: "faculty", status: "approved" },
    { personId: "u2", editionId: "e2", year: 2027, center: "CDSA", memberType: "student", status: "attended" },
    { personId: "u2", editionId: "e1", year: 2027, center: "CDSA", memberType: "student", status: "approved" },
    { personId: "u3", editionId: "e1", year: 2027, center: "CAC", memberType: "student", status: "requested" },
  ],
  jointActivities: [
    { editionId: "e2", year: 2027, status: "planned", centers: ["CAC", "CDSA"] },
    { editionId: null, year: null, status: "cancelled", centers: ["CAC", "CDSA"] },
  ],
  outcomes: [
    { editionId: "e1", year: 2027, center: "CAC", researchLeads: true, partnerships: false, studentOpportunities: true },
  ],
};

test("Appendix G metrics, unfiltered", () => {
  const m = computeMetrics(input, { today });
  assert.deepEqual(m.upcoming.map((e) => e.id), ["e1"]);
  assert.deepEqual(m.deadlinesWithin, { 7: 1, 15: 2, 30: 3 });
  assert.equal(m.papersSubmitted, 5); // includes the withdrawn paper that was submitted
  assert.equal(m.papersAccepted, 2);
  assert.deepEqual(m.acceptanceByCenter, [
    { center: "CAC", accepted: 2, rejected: 1, rate: 2 / 3 },
    { center: "CDSA", accepted: 1, rejected: 0, rate: 1 },
  ]);
  assert.equal(m.expenditure, 5000); // actual 2000 + estimate 3000; "interested" excluded
  assert.deepEqual(m.fundingUtilization, [{ id: "f1", name: "CCSE travel", used: 5000, limit: 10000, pct: 0.5 }]);
  assert.deepEqual(m.publicationsByCenter, [{ key: "CAC", count: 1 }]);
  assert.deepEqual(m.participation.faculty, 1);
  assert.deepEqual(m.participation.student, 1);
  assert.deepEqual(m.joint, { activities: 1, jointPapers: 1, sharedEditions: 1, total: 3 });
  assert.equal(m.costPerAcceptedPaper, 2500);
  assert.equal(m.costPerIndexedPublication, 5000);
  // e1: 1 accepted + 2*1 indexed + 2 opportunities = 5; e2: 1 accepted.
  assert.deepEqual(m.topBenefit.map((b) => [b.editionId, b.score, b.costPerPoint]), [["e1", 5, 400], ["e2", 1, 3000]]);
});

test("center filter and empty data", () => {
  const m = computeMetrics(input, { today, center: "CDSA" });
  assert.equal(m.expenditure, 3000);
  assert.equal(m.papersAccepted, 1);
  assert.deepEqual(m.acceptanceByCenter.map((a) => a.center), ["CDSA"]);
  // Funding used only counts this center's plans.
  assert.equal(m.fundingUtilization[0].used, 3000);
  const empty = computeMetrics({ ...input, papers: [], planning: [] }, { today });
  assert.equal(empty.expenditure, null);
  assert.equal(empty.costPerAcceptedPaper, null);
});
test("metricRows shows 'No data yet' instead of zero cost", () => {
  const m = computeMetrics(
    { editions: [], deadlines: [], papers: [], planning: [], fundingSources: [], participation: [], jointActivities: [], outcomes: [] },
    { today: new Date("2026-10-06") },
  );
  const rows = metricRows(m);
  assert.equal(rows.find((r) => r.label === "Cost per accepted paper")?.value, "No data yet");
  assert.equal(rows.find((r) => r.label === "Papers submitted")?.value, "0");
  assert.ok(rows.some((r) => r.group === "Joint planning"));
});
