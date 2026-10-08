import { test } from "node:test";
import assert from "node:assert/strict";
import { bestCost, fitOf, focusEdition, latestEvaluations, priorAttendance } from "./decision.ts";

const ed = (id: string, year: number, start: string | null, over: Partial<{ estimated_total_cost: number; registration_cost: number }> = {}) => ({
  id,
  year,
  start_date: start,
  estimated_total_cost: over.estimated_total_cost ?? null,
  registration_cost: over.registration_cost ?? null,
});

test("decision view focuses on the next edition that hasn't started (SCRUM-49)", () => {
  const today = "2026-10-08";
  const editions = [ed("e25", 2025, "2025-05-01"), ed("e26", 2026, "2026-05-01"), ed("e27", 2027, "2027-05-15"), ed("e28", 2028, "2028-05-01")];
  assert.equal(focusEdition(editions, today)?.id, "e27");
  assert.equal(focusEdition([ed("e25", 2025, "2025-05-01"), ed("e27", 2027, null)], today)?.id, "e27", "undated future edition");
  assert.equal(focusEdition([ed("e24", 2024, "2024-05-01"), ed("e25", 2025, "2025-05-01")], today)?.id, "e25", "else newest");
  assert.equal(focusEdition([], today), null);
});

test("strategic fit counts ratings, and weights them only once the sponsor sets weights", () => {
  const unweighted = fitOf([
    { name: "Research", weight: null, score: "high" },
    { name: "Students", weight: null, score: "high" },
    { name: "Industry", weight: null, score: "low" },
    { name: "Cost", weight: null, score: "not_rated" },
  ]);
  assert.deepEqual(
    { rated: unweighted.rated, total: unweighted.total, high: unweighted.high, low: unweighted.low, weighted: unweighted.weighted, level: unweighted.level },
    { rated: 3, total: 4, high: 2, low: 1, weighted: null, level: "medium" },
  );
  const weighted = fitOf([
    { weight: 3, score: "high" },
    { weight: 1, score: "low" },
  ]);
  assert.equal(weighted.weighted, 75); // (3*2 + 1*0) / (4*2)
  assert.equal(weighted.level, "high");
  assert.equal(fitOf("junk").level, null);
  assert.equal(fitOf([{ score: "not_rated" }]).rated, 0);
});

test("latest evaluation per center wins", () => {
  const rows = [
    { center: "CAC", evaluated_at: "2026-09-01", id: 1 },
    { center: "CAC", evaluated_at: "2026-10-01", id: 2 },
    { center: "CDSA", evaluated_at: "2026-08-01", id: 3 },
  ];
  assert.deepEqual(latestEvaluations(rows).map((r) => r.id), [2, 3]);
});

test("best-known cost prefers planning estimates, then the edition estimate, then fees", () => {
  const e = ed("e", 2027, null, { estimated_total_cost: 2500, registration_cost: 900 });
  assert.deepEqual(bestCost(e, [3200, null, 2800], []), { amount: 2800, source: "planning" });
  assert.deepEqual(bestCost(e, [0], [{ amount: 700, currency: "USD" }]), { amount: 2500, source: "edition" });
  assert.deepEqual(bestCost(ed("e", 2027, null), [], [{ amount: 700, currency: "USD" }, { amount: 500, currency: "EUR" }]), { amount: 700, source: "fee" });
  assert.deepEqual(bestCost(ed("e", 2027, null, { registration_cost: 900 }), [], []), { amount: 900, source: "fee" });
  assert.equal(bestCost(ed("e", 2027, null), [], []), null);
});

test("prior attendance lists earlier editions someone went to, newest first", () => {
  const editions = [ed("e24", 2024, null), ed("e25", 2025, null), ed("e26", 2026, null), ed("e27", 2027, null)];
  const planning = [
    { edition_id: "e25", status: "attended", center: "CAC" },
    { edition_id: "e26", status: "approved", center: "CAC" }, // planned, not attended
    { edition_id: "e27", status: "attended", center: "CAC" }, // the focus edition itself
  ];
  const outcomes = [
    { edition_id: "e25", center: "CDSA" },
    { edition_id: "e24", center: null },
  ];
  assert.deepEqual(priorAttendance(editions, editions[3], planning, outcomes), [
    { year: 2025, centers: ["CAC", "CDSA"] },
    { year: 2024, centers: ["CCSE"] },
  ]);
});
