import { test } from "node:test";
import assert from "node:assert/strict";
import { chatText, getChatSender, MAX_CHAT_LINES, WebhookChatSender } from "./chat.ts";

test("without ALERTS_WEBHOOK_URL chat posts are skipped, not failed (SCRUM-91)", async () => {
  for (const env of [{}, { ALERTS_WEBHOOK_URL: " " }, { ALERTS_WEBHOOK_URL: "http://insecure.example/hook" }]) {
    const chat = getChatSender(env);
    assert.equal(chat.configured, false);
    assert.equal((await chat.post({ title: "x", lines: [] })).status, "skipped");
  }
  assert.equal(getChatSender({ ALERTS_WEBHOOK_URL: "https://hooks.slack.com/services/T/B/x" }).provider, "slack");
  assert.equal(getChatSender({ ALERTS_WEBHOOK_URL: "https://prod-1.westus.logic.azure.com/workflows/x" }).provider, "teams");
});

test("the webhook gets a short text digest", async () => {
  let body = "";
  const fakeFetch = (async (_url: string, init: RequestInit) => {
    body = String(init.body);
    return new Response("1", { status: 200 });
  }) as unknown as typeof fetch;
  const chat = new WebhookChatSender("https://hooks.slack.com/x", "slack", fakeFetch);
  assert.deepEqual(await chat.post({ title: "Alerts", lines: ["ICSE 2027: Camera-Ready"], link: "https://a.b/deadlines" }), { status: "sent", id: null });
  assert.equal(JSON.parse(body).text, "Alerts\n\n- ICSE 2027: Camera-Ready\n\nhttps://a.b/deadlines");

  const failing = new WebhookChatSender("https://x.example", "webhook", (async () => new Response("", { status: 400 })) as unknown as typeof fetch);
  assert.equal((await failing.post({ title: "t", lines: [] })).status, "failed");
});

test("long digests are capped", () => {
  const text = chatText({ title: "T", lines: Array.from({ length: MAX_CHAT_LINES + 4 }, (_, i) => `line ${i}`) });
  assert.ok(text.endsWith("- and 4 more"));
  assert.equal(text.split("\n").filter((l) => l.startsWith("- line")).length, MAX_CHAT_LINES);
});
