import { test } from "node:test";
import assert from "node:assert/strict";
import { compareCosts, totalCost, type CostOption } from "./costs.ts";

test("sponsor total-cost formula subtracts funding and discounts, floored at zero", () => {
  assert.equal(
    totalCost({ registration: 500, travel: 400, accommodation: 300, visa: 100, localTransport: 50, publication: 150, discount: 75, funding: 200 }),
    1225,
  );
  assert.equal(totalCost({ registration: 100, funding: 500 }), 0);
  assert.equal(totalCost({}), 0);
});

const base: CostOption = {
  editionId: "a",
  conferenceId: "ca",
  label: "A 2027",
  startDate: "2027-05-01",
  blacklisted: false,
  themeIds: ["ai"],
  qualityTier: "a",
  indexing: ["scopus"],
  indexingVerified: true,
  eligibility: ["student", "faculty"],
  costUsd: 2000,
  costSource: "planning",
};

test("cheapest qualifying edition wins; unqualified and blacklisted ones are skipped", () => {
  const options: CostOption[] = [
    base,
    { ...base, editionId: "b", costUsd: 1200 },
    { ...base, editionId: "c", costUsd: 300, qualityTier: "c" },
    { ...base, editionId: "d", costUsd: 100, blacklisted: true },
    { ...base, editionId: "e", costUsd: null },
  ];
  const r = compareCosts(options, { minTier: "b", indexing: "scopus", theme: "ai", from: "2027-01-01" });
  assert.equal(r.cheapest?.editionId, "b");
  assert.deepEqual(r.priced.map((o) => o.editionId), ["b", "a"]);
  assert.deepEqual(r.unpriced.map((o) => o.editionId), ["e"]);
});
