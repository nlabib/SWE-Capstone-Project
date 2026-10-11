import { test } from "node:test";
import assert from "node:assert/strict";
import { date, FormError, isRealDate } from "./forms.ts";

const form = (value: string) => {
  const f = new FormData();
  f.set("due_date", value);
  return f;
};

test("date accepts real calendar days", () => {
  assert.equal(date(form("2028-02-29"), "due_date"), "2028-02-29");
  assert.equal(date(form(" "), "due_date"), null);
});

test("date rejects days that don't exist instead of rolling them over", () => {
  assert.throws(() => date(form("2026-02-31"), "due_date"), FormError);
  assert.throws(() => date(form("2027-02-29"), "due_date"), FormError);
  assert.throws(() => date(form("2026-04-31"), "due_date"), FormError);
  assert.throws(() => date(form("2026-13-01"), "due_date"), FormError);
  assert.ok(!isRealDate("2026-00-10"));
});
