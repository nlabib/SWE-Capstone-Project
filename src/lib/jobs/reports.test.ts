import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_HEADER, buildReport, type ReportData, type ReportSubscription } from "./reports.ts";
import { buildAlertEmails, owedRetries, type PlannedAlert } from "./alerts.ts";
import { fetchAll } from "./paged.ts";

const CAC = "c-cac";
const CDSA = "c-cdsa";
const now = new Date("2026-10-05T13:00:00Z");

const data: ReportData = {
  today: "2026-10-05",
  conferences: [
    { id: "k1", label: "NeurIPS", createdAt: "2026-10-01T10:00:00Z", centerIds: [CAC], centerCodes: ["CAC"] },
    { id: "k2", label: "KDD", createdAt: "2026-10-02T10:00:00Z", centerIds: [CDSA], centerCodes: ["CDSA"] },
    { id: "k3", label: "Old Conf", createdAt: "2026-01-01T10:00:00Z", centerIds: [CAC], centerCodes: ["CAC"] },
  ],
  editions: new Map([
    ["e1", { label: "NeurIPS 2026", conferenceId: "k1", year: 2026, startDate: "2026-12-07", location: "Vancouver, Canada", centerIds: [CAC] }],
    ["e2", { label: "KDD 2027", conferenceId: "k2", year: 2027, startDate: "2027-08-01", location: null, centerIds: [CDSA] }],
  ]),
  planning: [
    { editionId: "e1", centerId: CAC, centerCode: "CAC", statusCode: "approved", status: "Approved", total: 4200 },
    { editionId: "e2", centerId: CDSA, centerCode: "CDSA", statusCode: "interested", status: "Interested", total: 3000 },
  ],
  deadlines: [
    { editionId: "e1", dueDate: "2026-10-20", type: "Early Registration", centerId: null, centerCode: null },
    { editionId: "e2", dueDate: "2026-10-25", type: "Call for Papers", centerId: CDSA, centerCode: "CDSA" },
    { editionId: "e2", dueDate: "2027-03-01", type: "Hotel Booking", centerId: null, centerCode: null },
  ],
  outcomes: [{ editionId: "e1", centerId: CAC, centerCode: "CAC", createdAt: "2026-10-03T00:00:00Z", assessment: "Worth it" }],
  followUps: [
    { editionId: "e1", centerId: CAC, centerCode: "CAC", action: "Email =HYPERLINK partner", owner: "Dr. Lee", dueDate: "2026-09-30", status: "open" },
  ],
};

const sub = (over: Partial<ReportSubscription> = {}): ReportSubscription => ({
  id: "s1",
  recipient_email: "director@example.edu",
  recipient_name: null,
  center_id: null,
  frequency: "weekly",
  reporting_period_days: 30,
  sections: ["new_conferences", "under_evaluation", "upcoming_deadlines", "decisions_required", "planned", "budget", "recent_outcomes", "follow_ups"],
  include_csv: true,
  last_sent_at: null,
  centers: null,
  ...over,
});

const count = (r: ReturnType<typeof buildReport>, key: string) => r.sections.find((s) => s.key === key)?.items.length;

test("all-center report covers every section within the period", () => {
  const r = buildReport(sub(), data, now);
  assert.equal(count(r, "new_conferences"), 2); // Old Conf is before the weekly window
  assert.equal(count(r, "under_evaluation"), 1);
  assert.equal(count(r, "upcoming_deadlines"), 2); // March hotel deadline is past the 30-day period
  assert.equal(count(r, "decisions_required"), 1); // KDD is "interested" with a CFP inside the period
  assert.equal(count(r, "planned"), 1);
  assert.equal(count(r, "recent_outcomes"), 1);
  assert.equal(count(r, "follow_ups"), 1);
  assert.equal(r.sections.find((s) => s.key === "follow_ups")?.items[0].status, "Overdue");
  assert.match(r.subject, /all centers/);
});

test("center-scoped report only shows that center's rows", () => {
  const r = buildReport(sub({ center_id: CAC, centers: { code: "CAC" } }), data, now);
  assert.equal(count(r, "new_conferences"), 1);
  assert.equal(count(r, "under_evaluation"), 0);
  assert.equal(count(r, "upcoming_deadlines"), 1);
  assert.equal(count(r, "decisions_required"), 0);
  const budget = r.sections.find((s) => s.key === "budget")!.items;
  assert.deepEqual(budget.map((b) => [b.center, b.status, b.amount]), [["CAC", "Approved", 4200]]);
  assert.match(r.subject, /CAC/);
});

test("only the subscribed sections are included, in the standard order", () => {
  const r = buildReport(sub({ sections: ["follow_ups", "upcoming_deadlines"] }), data, now);
  assert.deepEqual(r.sections.map((s) => s.key), ["upcoming_deadlines", "follow_ups"]);
});

test("CSV has one row per item and neutralises formula-looking text", () => {
  const r = buildReport(sub(), data, now);
  const lines = r.csv!.trim().split("\r\n");
  const items = r.sections.reduce((n, s) => n + s.items.length, 0);
  assert.equal(lines.length, items + 1);
  assert.equal(lines[0], CSV_HEADER.map((h) => `"${h}"`).join(","));
  assert.ok(!r.csv!.includes(',"=HYPERLINK'));
  assert.equal(buildReport(sub({ include_csv: false }), data, now).csv, null);
});

test("email HTML escapes data from the database", () => {
  const evil: ReportData = { ...data, conferences: [{ ...data.conferences[0], label: "<script>x</script>" }] };
  const r = buildReport(sub(), evil, now);
  assert.ok(!r.html.includes("<script>"));
  assert.ok(r.html.includes("&lt;script&gt;"));
});

test("alert digests group by recipient and kind", () => {
  const base: PlannedAlert = {
    dedupeKey: "k",
    kind: "deadline",
    configId: "a",
    configName: "Default",
    conferenceId: "k1",
    editionId: "e1",
    deadlineId: "d1",
    centerId: null,
    centerCode: null,
    windowDays: 30,
    dueDate: "2026-10-20",
    daysLeft: 15,
    title: "NeurIPS 2026: Early Registration",
    detail: "",
    recipients: ["admin@x.edu", "owner@x.edu"],
  };
  const emails = buildAlertEmails(
    [
      base,
      { ...base, dedupeKey: "k2", deadlineId: "d2", title: "KDD 2027: Call for Papers", recipients: ["admin@x.edu"] },
      { ...base, dedupeKey: "k3", kind: "new_conference", title: "New conference: ICML", recipients: ["admin@x.edu"] },
    ],
    {},
  );
  const admin = emails.filter((e) => e.to === "admin@x.edu");
  assert.equal(admin.length, 2);
  assert.equal(admin.find((e) => e.kind === "deadline_alerts")?.alerts.length, 2);
  assert.equal(emails.find((e) => e.to === "owner@x.edu")?.alerts.length, 1);
  assert.equal(admin.find((e) => e.kind === "new_conferences")?.subject, "New conference: ICML");
});

test("retries go only to recipients an earlier run didn't reach", () => {
  const alert = (key: string, recipients: string[]): PlannedAlert => ({
    dedupeKey: key,
    kind: "deadline",
    configId: "a",
    configName: "Default",
    conferenceId: "k1",
    editionId: "e1",
    deadlineId: key,
    centerId: null,
    centerCode: null,
    windowDays: 7,
    dueDate: "2026-10-10",
    daysLeft: 5,
    title: `Conf: ${key}`,
    detail: "",
    recipients,
  });
  const raised = new Map([
    ["half", { id: "ev-half" }],
    ["done", { id: "ev-done" }],
    ["none", { id: "ev-none" }],
  ]);
  // "half": the admin got it, the owner's send failed. "done": everyone got it.
  // "none": the run stopped before sending anything.
  const delivered = new Set(["admin@x.edu|ev-half", "admin@x.edu|ev-done", "owner@x.edu|ev-done"]);
  const retries = owedRetries(
    [alert("half", ["Admin@x.edu", "owner@x.edu"]), alert("done", ["admin@x.edu", "owner@x.edu"]), alert("none", ["admin@x.edu"])],
    raised,
    delivered,
  );
  assert.deepEqual(
    retries.map((r) => [r.dedupeKey, r.recipients]),
    [
      ["half", ["owner@x.edu"]],
      ["none", ["admin@x.edu"]],
    ],
  );
});

test("fetchAll keeps reading pages past the 1,000 row cap", async () => {
  const rows = Array.from({ length: 2345 }, (_, i) => i);
  const asked: [number, number][] = [];
  const got = await fetchAll(async (from, to) => {
    asked.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  });
  assert.equal(got.length, 2345);
  assert.deepEqual(asked, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ]);
  await assert.rejects(fetchAll(async () => ({ data: null, error: { message: "boom" } })), /boom/);
});
