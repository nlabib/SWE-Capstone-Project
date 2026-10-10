import { test } from "node:test";
import assert from "node:assert/strict";
import { alertChatMessage, buildAlertEmails, planEscalations } from "./alerts.ts";

const now = new Date("2026-10-10T12:00:00Z");
const config = { id: "esc", name: "Escalate", reminder_days: [3], center_id: null, deadline_type: null };
const people = [
  { id: "ana", email: "ana@ksu.edu", full_name: "Ana Student", role: "contributor", center_id: "cac" },
  { id: "sup", email: "sup@ksu.edu", full_name: "Sam Supervisor", role: "supervisor", center_id: "cac" },
  { id: "coord-cac", email: "cc@ksu.edu", full_name: "CAC Coordinator", role: "coordinator", center_id: "cac" },
  { id: "coord-cdsa", email: "cd@ksu.edu", full_name: "CDSA Coordinator", role: "coordinator", center_id: "cdsa" },
];
const deadline = (id: string, due: string, center: { id: string; code: string } | null = null) => ({
  id,
  due_date: due,
  deadline_type: "camera_ready",
  center_id: center?.id ?? null,
  deadline_types: { label: "Camera-Ready Submission" },
  centers: center ? { code: center.code } : null,
  conference_editions: { id: "ed", year: 2027, conferences: { id: "conf", name: "Intl Conf on Software Engineering", acronym: "ICSE" } },
});
const going = [{ edition_id: "ed", person_id: "ana", supervisor_id: "sup", center_id: "cac", centers: { code: "CAC" } }];

test("an unfinished deadline inside the window goes to the supervisor and the center coordinator (SCRUM-90)", () => {
  const [alert, ...rest] = planEscalations([config], [deadline("d1", "2026-10-12")], going, people, now);
  assert.equal(rest.length, 0);
  assert.equal(alert.kind, "escalation");
  assert.equal(alert.dedupeKey, "escalation:esc:d1:3:2026-10-12");
  assert.deepEqual(alert.recipients.sort(), ["cc@ksu.edu", "sup@ksu.edu"]);
  assert.match(alert.title, /^ICSE 2027: Camera-Ready Submission not done$/);
  assert.match(alert.detail, /2 days left, not marked done\. Going: Ana Student \(CAC\)\./);
});

test("no escalation outside the window, or when nobody is going to a conference-wide deadline", () => {
  assert.equal(planEscalations([config], [deadline("d1", "2026-10-20")], going, people, now).length, 0);
  assert.equal(planEscalations([config], [deadline("d1", "2026-10-12")], [], people, now).length, 0);
});

test("a center's own deadline reaches its coordinators even when nobody has asked to go", () => {
  const [alert] = planEscalations([config], [deadline("d2", "2026-10-11", { id: "cdsa", code: "CDSA" })], going, people, now);
  assert.deepEqual(alert.recipients, ["cd@ksu.edu"]);
  assert.deepEqual(alert.going, []);
});

test("a center-scoped escalation rule only covers that center", () => {
  const cdsaOnly = { ...config, center_id: "cdsa" };
  assert.equal(planEscalations([cdsaOnly], [deadline("d1", "2026-10-12")], going, people, now).length, 0);
  assert.equal(planEscalations([{ ...config, deadline_type: "early_registration" }], [deadline("d1", "2026-10-12")], going, people, now).length, 0);
});

test("escalations get their own digest email, and new alerts make one chat post", () => {
  const alerts = planEscalations([config], [deadline("d1", "2026-10-12")], going, people, now);
  const emails = buildAlertEmails(alerts, { APP_URL: "https://cipp.example" });
  assert.equal(emails.length, 2);
  assert.ok(emails.every((e) => e.kind === "escalations"));
  assert.equal(emails[0].subject, "Not done yet: ICSE 2027: Camera-Ready Submission");
  assert.match(emails[0].html, /Ana Student \(CAC\)/);
  assert.match(emails[0].text, /https:\/\/cipp\.example\/deadlines/);

  const chat = alertChatMessage(alerts, { APP_URL: "https://cipp.example" });
  assert.equal(chat?.title, "CCSE conference alerts: 1 new");
  assert.equal(chat?.lines.length, 1);
  assert.equal(alertChatMessage([]), null);
});
