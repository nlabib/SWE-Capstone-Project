import { test } from "node:test";
import assert from "node:assert/strict";
import { recommend, terms } from "./recommend.ts";

const confs = [
  { id: "1", name: "Neural Information Processing Systems", acronym: "NeurIPS", description: "Machine learning and computational neuroscience.", keywords: ["deep learning", "reinforcement learning"], themes: ["Artificial Intelligence"] },
  { id: "2", name: "IEEE Symposium on Security and Privacy", acronym: "S&P", description: null, keywords: ["intrusion detection", "malware"], themes: ["Cybersecurity"] },
  { id: "3", name: "Healthcare Informatics Summit", acronym: null, description: "Clinical data.", keywords: [], themes: ["Healthcare"] },
];

test("terms drops stopwords and stems plurals", () => {
  assert.deepEqual(terms("The networks of Learning systems"), ["network", "learn"]);
});

test("an abstract ranks the matching conference first and says why", () => {
  const recs = recommend("We propose a deep learning model for malware and intrusion detection in networks.", confs);
  assert.equal(recs[0].conference.id, "2");
  assert.ok(recs[0].matched.includes("intrusion detection"));
  assert.ok(recs.some((r) => r.conference.id === "1"));
  assert.ok(!recs.some((r) => r.conference.id === "3"));
});

test("empty or stopword-only text recommends nothing", () => {
  assert.deepEqual(recommend("the and of", confs), []);
  assert.deepEqual(recommend("", confs), []);
});
