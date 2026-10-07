import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetSummary, periodOf } from "./budget.ts";

const r = (center: string, period: string | null, totalUsd: number | null, actualUsd: number | null = null, statusCode = "approved") => ({
  center,
  period,
  year: 2027,
  statusCode,
  attendees: 2,
  totalUsd,
  actualUsd,
});

test("costs add up by center and period, using actuals once known", () => {
  const s = budgetSummary([
    r("CAC", "FY2027", 1000),
    r("CAC", "FY2027", 500, 650.5),
    r("CDSA", "FY2027", 2000),
    r("CAC", null, 300),
    r("CDSA", "FY2027", 9999, null, "not_attending"),
  ]);
  assert.deepEqual(
    s.rows.map((x) => [x.center, x.period, x.records, x.estimatedUsd, x.actualUsd, x.expectedUsd]),
    [
      ["CAC", "FY2027", 2, 1500, 650.5, 1650.5],
      ["CDSA", "FY2027", 1, 2000, 0, 2000],
      ["CAC", "2027 (edition year)", 1, 300, 0, 300],
    ],
  );
  assert.deepEqual(s.byCenter.map((x) => [x.center, x.expectedUsd]), [["CAC", 1950.5], ["CDSA", 2000]]);
  assert.equal(s.total.expectedUsd, 3950.5);
  assert.equal(s.total.attendees, 8, "not-attending records are left out");
});

test("a blank period falls back to the edition year", () => {
  assert.equal(periodOf({ period: "  ", year: 2028 }), "2028 (edition year)");
  assert.equal(periodOf({ period: "AY2026-27", year: 2027 }), "AY2026-27");
});
