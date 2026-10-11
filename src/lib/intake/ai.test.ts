import { test } from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import {
  AI_CONFIDENCE,
  aiCandidates,
  aiConfigured,
  aiExtractorFromEnv,
  aiPrompt,
  AnthropicExtractor,
  DisabledAi,
  missingFields,
  type AiRequest,
} from "./ai.ts";
import { extractConferenceInfo, pageText } from "./extract.ts";

const TYPES = [
  { code: "full_paper_submission", label: "Full paper submission" },
  { code: "camera_ready", label: "Camera-ready" },
];

const PAGE = `<html><head><title>SECON 2027 | Southeast Computing Conference</title></head><body>
<h1>SECON 2027</h1>
<p>Join us in Atlanta, Georgia for three days of talks on software and security.</p>
<p>When: the week of June 14th, 2027 (Mon through Wed)</p>
<p>Papers are due no later than the first of March, 2027.</p>
</body></html>`;

function request(): AiRequest {
  const extraction = extractConferenceInfo(PAGE, "https://secon.example.org/2027", { today: "2026-10-11" });
  return {
    url: "https://secon.example.org/2027",
    title: extraction.title,
    text: pageText(PAGE),
    fields: missingFields(extraction.candidates, TYPES),
    today: "2026-10-11",
  };
}

test("only fields the rules missed are asked for, never the page address", () => {
  const r = request();
  const keys = r.fields.map((f) => `${f.target}.${f.field}`);
  assert.ok(keys.includes("conference_editions.city"));
  assert.ok(keys.includes("deadlines.full_paper_submission"));
  assert.ok(!keys.includes("conference_editions.edition_url"));
  // The year picks the edition, so it never comes from the AI.
  assert.ok(!missingFields([], TYPES).some((f) => f.field === "year"));
  // The rules found the name and edition label in the title.
  assert.ok(!keys.includes("conferences.name"));
  assert.ok(!keys.includes("conference_editions.edition_label"));
});

test("AI answers become low-confidence candidates only when the quote is on the page", () => {
  const r = request();
  const found = aiCandidates(
    [
      { target: "conference_editions", field: "city", value: "Atlanta", quote: "Join us in Atlanta, Georgia" },
      { target: "conference_editions", field: "region", value: "Georgia", quote: "in  Atlanta,\nGeorgia" },
      { target: "conference_editions", field: "start_date", value: "2027-06-14", quote: "the week of June 14th, 2027" },
      { target: "deadlines", field: "full_paper_submission", value: "2027-03-01", quote: "Papers are due no later than the first of March, 2027." },
      // Not on the page: dropped.
      { target: "conference_editions", field: "venue", value: "Georgia World Congress Center", quote: "Georgia World Congress Center" },
      // Not asked for (the rules already found it): dropped.
      { target: "conferences", field: "name", value: "Something else", quote: "SECON 2027" },
      // Invalid value for the column: dropped.
      { target: "conference_editions", field: "end_date", value: "mid June", quote: "Mon through Wed" },
      // Unknown field: dropped.
      { target: "conferences", field: "budget", value: "1000", quote: "three days" },
      // Duplicate of an earlier answer: first one wins.
      { target: "conference_editions", field: "city", value: "Savannah", quote: "Atlanta" },
    ],
    r,
  );
  assert.deepEqual(
    found.map((c) => [c.target, c.field, c.value]),
    [
      ["conference_editions", "city", "Atlanta"],
      ["conference_editions", "region", "Georgia"],
      ["conference_editions", "start_date", "2027-06-14"],
      ["deadlines", "full_paper_submission", "2027-03-01"],
    ],
  );
  assert.ok(found.every((c) => c.confidence === AI_CONFIDENCE && c.evidence.startsWith("AI suggestion")));
});

test("years are stored as numbers and too-short quotes don't count", () => {
  const r = request();
  r.fields.push({ target: "conference_editions", field: "year", label: "Year" });
  const found = aiCandidates(
    [
      { target: "conference_editions", field: "year", value: "2027", quote: "SECON 2027" },
      { target: "conference_editions", field: "country", value: "USA", quote: "in" },
    ],
    r,
  );
  assert.deepEqual(found.map((c) => c.value), [2027]);
});

test("without a key the step is skipped and says what it needs", async () => {
  assert.equal(aiConfigured({}), false);
  assert.equal(aiConfigured({ ANTHROPIC_API_KEY: "  " }), false);
  assert.ok(aiExtractorFromEnv({}) instanceof DisabledAi);
  const r = await new DisabledAi().extract();
  assert.equal(r.status, "skipped");
  assert.match(r.status === "skipped" ? r.reason : "", /ANTHROPIC_API_KEY/);
  assert.equal(aiExtractorFromEnv({ ANTHROPIC_API_KEY: "sk-test" }).configured, true);
});

test("the prompt carries the fields and caps the page text", () => {
  const r = request();
  r.text = "x".repeat(50_000);
  const p = aiPrompt(r);
  assert.match(p, /field "city": City/);
  assert.match(p, /\[page text cut here\]/);
  assert.ok(p.length < 45_000);
});

type Create = Anthropic["messages"]["create"];
function fakeClient(reply: (params: unknown) => unknown) {
  return { messages: { create: (async (params: unknown) => reply(params)) as unknown as Create } } as unknown as Pick<Anthropic, "messages">;
}

test("the Anthropic extractor asks for structured output and reads the answer", async () => {
  let sent: Record<string, unknown> = {};
  const ai = new AnthropicExtractor(
    "sk-test",
    undefined,
    fakeClient((params) => {
      sent = params as Record<string, unknown>;
      return {
        stop_reason: "end_turn",
        content: [
          { type: "thinking", thinking: "..." },
          { type: "text", text: JSON.stringify({ fields: [{ target: "conference_editions", field: "city", value: "Atlanta", quote: "Atlanta" }, { bad: true }] }) },
        ],
      };
    }),
  );
  const r = await ai.extract(request());
  assert.deepEqual(r, { status: "ok", answers: [{ target: "conference_editions", field: "city", value: "Atlanta", quote: "Atlanta" }] });
  assert.equal(sent.model, "claude-opus-5-5");
  assert.equal((sent.output_config as { format: { type: string } }).format.type, "json_schema");
});

test("refusals, cut-off answers and API errors fail softly", async () => {
  const refused = await new AnthropicExtractor("k", undefined, fakeClient(() => ({ stop_reason: "refusal", content: [] }))).extract(request());
  assert.equal(refused.status, "failed");
  const cut = await new AnthropicExtractor("k", undefined, fakeClient(() => ({ stop_reason: "max_tokens", content: [] }))).extract(request());
  assert.equal(cut.status, "failed");
  const garbled = await new AnthropicExtractor(
    "k",
    undefined,
    fakeClient(() => ({ stop_reason: "end_turn", content: [{ type: "text", text: "{not json" }] })),
  ).extract(request());
  assert.deepEqual(garbled, { status: "failed", error: "The AI's answer wasn't readable." });
  const denied = await new AnthropicExtractor(
    "k",
    undefined,
    fakeClient(() => {
      throw new Anthropic.AuthenticationError(401, { type: "error" }, "invalid x-api-key", new Headers());
    }),
  ).extract(request());
  assert.deepEqual(denied, { status: "failed", error: "The AI API key was refused. Check ANTHROPIC_API_KEY." });
});

test("nothing to ask means no call", async () => {
  let called = false;
  const ai = new AnthropicExtractor("k", undefined, fakeClient(() => ((called = true), {})));
  assert.deepEqual(await ai.extract({ ...request(), fields: [] }), { status: "ok", answers: [] });
  assert.equal(called, false);
});
