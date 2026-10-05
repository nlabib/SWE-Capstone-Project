import { test } from "node:test";
import assert from "node:assert/strict";
import { ResendSender, getEmailSender } from "./sender.ts";

const message = { to: "director@example.edu", subject: "Report", html: "<p>Hi</p>", text: "Hi" };

test("without RESEND_API_KEY sends are skipped, not failed", async () => {
  const sender = getEmailSender({});
  assert.equal(sender.provider, "none");
  assert.equal(sender.configured, false);
  const result = await sender.send(message);
  assert.equal(result.status, "skipped");
});

test("with a key, Resend gets the message and a base64 CSV attachment", async () => {
  let call: { url: string; init: RequestInit } | undefined;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    call = { url, init };
    return new Response(JSON.stringify({ id: "msg_1" }), { status: 200 });
  }) as unknown as typeof fetch;
  const sender = new ResendSender("re_test", "CCSE <a@b.c>", fakeFetch);
  const result = await sender.send({ ...message, attachments: [{ filename: "r.csv", content: "a,b\r\n", contentType: "text/csv" }] });

  assert.deepEqual(result, { status: "sent", id: "msg_1" });
  assert.equal(call?.url, "https://api.resend.com/emails");
  assert.equal((call?.init.headers as Record<string, string>).Authorization, "Bearer re_test");
  const body = JSON.parse(String(call?.init.body));
  assert.deepEqual(body.to, ["director@example.edu"]);
  assert.equal(body.from, "CCSE <a@b.c>");
  assert.equal(Buffer.from(body.attachments[0].content, "base64").toString("utf8"), "a,b\r\n");
});

test("a provider error comes back as failed with its message", async () => {
  const fakeFetch = (async () =>
    new Response(JSON.stringify({ message: "Domain not verified" }), { status: 403 })) as unknown as typeof fetch;
  const result = await new ResendSender("re_test", "x@y.z", fakeFetch).send(message);
  assert.deepEqual(result, { status: "failed", error: "Domain not verified" });
});
