import { test } from "node:test";
import assert from "node:assert/strict";
import { isAuthorizedCron, jobSettings } from "./run.ts";

test("cron routes need the exact bearer secret", () => {
  assert.ok(isAuthorizedCron("Bearer s3cret", "s3cret"));
  assert.ok(!isAuthorizedCron("Bearer wrong", "s3cret"));
  assert.ok(!isAuthorizedCron("s3cret", "s3cret"));
  assert.ok(!isAuthorizedCron(null, "s3cret"));
});

test("cron routes stay closed when no secret is configured", () => {
  assert.ok(!isAuthorizedCron("Bearer ", ""));
  assert.ok(!isAuthorizedCron("Bearer undefined", undefined));
});

test("job settings report which keys are present without exposing them", () => {
  const s = jobSettings({ CRON_SECRET: "x", RESEND_API_KEY: " " });
  assert.deepEqual(s, { cronSecret: true, serviceKey: false, email: false, emailProvider: null, emailFrom: null, chat: false, sms: false });
});
