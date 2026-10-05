import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, isDue, nextSendAt, reminderWindow, reportSince } from "./schedule.ts";

test("reminder window is the smallest window that still covers the deadline", () => {
  const windows = [90, 60, 30, 14, 7];
  assert.equal(reminderWindow(20, windows), 30);
  assert.equal(reminderWindow(30, windows), 30);
  assert.equal(reminderWindow(7, windows), 7);
  assert.equal(reminderWindow(0, windows), 7);
  assert.equal(reminderWindow(91, windows), null);
  assert.equal(reminderWindow(-1, windows), null);
  assert.equal(reminderWindow(5, []), null);
});

test("next send follows the frequency, with an hour of slack for the daily cron", () => {
  const from = new Date("2026-10-05T13:05:00Z");
  assert.equal(nextSendAt("weekly", from).toISOString(), "2026-10-12T12:05:00.000Z");
  assert.equal(nextSendAt("biweekly", from).toISOString(), "2026-10-19T12:05:00.000Z");
  assert.equal(nextSendAt("monthly", from).toISOString(), "2026-11-05T12:05:00.000Z");
  assert.equal(nextSendAt("quarterly", from).toISOString(), "2027-01-05T12:05:00.000Z");
  // A weekly report sent at 13:05 is due again at next week's 13:00 run.
  assert.ok(isDue({ is_enabled: true, next_send_at: nextSendAt("weekly", from).toISOString() }, new Date("2026-10-12T13:00:00Z")));
});

test("monthly and quarterly sends clamp to the end of shorter months", () => {
  assert.equal(nextSendAt("monthly", new Date("2027-01-31T13:00:00Z")).toISOString(), "2027-02-28T12:00:00.000Z");
  assert.equal(nextSendAt("monthly", new Date("2028-01-31T13:00:00Z")).toISOString(), "2028-02-29T12:00:00.000Z");
  assert.equal(nextSendAt("quarterly", new Date("2026-11-30T13:00:00Z")).toISOString(), "2027-02-28T12:00:00.000Z");
  assert.equal(nextSendAt("monthly", new Date("2026-12-15T13:00:00Z")).toISOString(), "2027-01-15T12:00:00.000Z");
});

test("a subscription is due when never scheduled or its time has come, and never when paused", () => {
  const now = new Date("2026-10-05T13:00:00Z");
  assert.ok(isDue({ is_enabled: true, next_send_at: null }, now));
  assert.ok(isDue({ is_enabled: true, next_send_at: "2026-10-05T12:00:00Z" }, now));
  assert.ok(!isDue({ is_enabled: true, next_send_at: "2026-10-06T12:00:00Z" }, now));
  assert.ok(!isDue({ is_enabled: false, next_send_at: null }, now));
});

test("report covers changes since the last send, or one cycle back for the first one", () => {
  const now = new Date("2026-10-05T13:00:00Z");
  assert.equal(reportSince({ last_sent_at: "2026-09-28T13:00:00Z", frequency: "weekly" }, now).toISOString(), "2026-09-28T13:00:00.000Z");
  assert.equal(reportSince({ last_sent_at: null, frequency: "weekly" }, now).toISOString(), "2026-09-28T13:00:00.000Z");
});

test("addDays crosses month and year ends", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addDays("2026-10-05", -5), "2026-09-30");
});
