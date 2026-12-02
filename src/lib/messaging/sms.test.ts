import { test } from "node:test";
import assert from "node:assert/strict";
import { getChatSender, MultiChatSender } from "./chat.ts";
import { getSmsSender, MAX_SMS_LENGTH, smsRecipients, smsText, TwilioSmsSender } from "./sms.ts";

const TWILIO = { TWILIO_ACCOUNT_SID: "AC123", TWILIO_AUTH_TOKEN: "tok", TWILIO_FROM: "+14045550000", SMS_TO: "+14045551234" };

test("text alerts are skipped, not failed, until every Twilio setting is there (FR-41)", async () => {
  for (const env of [{}, { ...TWILIO, TWILIO_AUTH_TOKEN: "" }, { ...TWILIO, SMS_TO: "4045551234" }]) {
    const sms = getSmsSender(env);
    assert.equal(sms.configured, false);
    assert.equal((await sms.post({ title: "x", lines: [] })).status, "skipped");
  }
  assert.equal(getSmsSender(TWILIO).provider, "twilio");
});

test("SMS_TO keeps only +country-code numbers, once each", () => {
  assert.deepEqual(smsRecipients("+14045551234, 404-555, +14045551234;+447700900123"), ["+14045551234", "+447700900123"]);
  assert.deepEqual(smsRecipients(undefined), []);
});

test("texts stay short and count what was left out", () => {
  const text = smsText({ title: "CIPP alerts", lines: Array.from({ length: 40 }, (_, i) => `Conference ${i}: Camera-ready due in 7 days`), link: "https://a.b/deadlines" });
  assert.ok(text.length <= MAX_SMS_LENGTH);
  assert.match(text, /\+\d+ more\nhttps:\/\/a\.b\/deadlines$/);
  assert.equal(smsText({ title: "T", lines: ["one"] }), "T\n- one");
});

test("Twilio gets one form post per number with basic auth", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Response.json({ sid: "SM1" }, { status: 201 });
  }) as unknown as typeof fetch;
  const sms = new TwilioSmsSender("AC123", "tok", "+14045550000", ["+14045551234", "+14045555678"], fakeFetch);
  assert.deepEqual(await sms.post({ title: "Alerts", lines: ["ICSE"] }), { status: "sent", id: "SM1" });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Basic ${Buffer.from("AC123:tok").toString("base64")}`);
  const form = new URLSearchParams(String(calls[1].init.body));
  assert.equal(form.get("To"), "+14045555678");
  assert.equal(form.get("Body"), "Alerts\n- ICSE");

  const failing = new TwilioSmsSender("AC1", "t", "+1", ["+14045551234"], (async () => new Response("", { status: 401 })) as unknown as typeof fetch);
  const r = await failing.post({ title: "t", lines: [] });
  assert.equal(r.status, "failed");
  assert.ok(r.status === "failed" && !r.error.includes("1234"), "phone number is masked in errors");
});

test("chat and text go out together when both are set up", async () => {
  const both = getChatSender({ ...TWILIO, ALERTS_WEBHOOK_URL: "https://hooks.slack.com/services/x" });
  assert.ok(both instanceof MultiChatSender);
  assert.equal(both.provider, "slack+twilio");
  assert.equal(getChatSender(TWILIO).provider, "twilio");
  assert.equal(getChatSender({}).configured, false);
});
