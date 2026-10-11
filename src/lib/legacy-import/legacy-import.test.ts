import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapColumns } from "./columns.ts";
import { parseDate, parseDateRange, parseLocation, parseMoney, parseUrl, splitName } from "./normalize.ts";
import { planImport, type ImportPlan } from "./plan.ts";
import { readTable } from "./read-table.ts";
import { opsToSql, rowLogCsv } from "./report.ts";
import { applyToSnapshot, seedSnapshot } from "./test-helpers.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const TODAY = "2026-10-05";

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

function sample(): { plan: ImportPlan; table: ReturnType<typeof readTable> } {
  const table = readTable("sample-legacy.csv", fixture("sample-legacy.csv"));
  return { table, plan: planImport(table, seedSnapshot(), { source: "sample.csv", newId: counter(), today: TODAY }) };
}

test("reads date ranges in the usual spreadsheet shapes", () => {
  assert.deepEqual(parseDateRange("Oct 9-11, 2026").value, { start: "2026-10-09", end: "2026-10-11", year: 2026 });
  assert.deepEqual(parseDateRange("March 30 - April 2, 2026").value, { start: "2026-03-30", end: "2026-04-02", year: 2026 });
  assert.deepEqual(parseDateRange("Dec 30, 2026 – Jan 2, 2027").value, { start: "2026-12-30", end: "2027-01-02", year: 2026 });
  assert.deepEqual(parseDateRange("Dec 30 - Jan 2, 2027").value, { start: "2026-12-30", end: "2027-01-02", year: 2026 });
  assert.deepEqual(parseDateRange("3/3/2026-3/5/2026").value, { start: "2026-03-03", end: "2026-03-05", year: 2026 });
  assert.deepEqual(parseDateRange("2026-03-03 to 2026-03-05").value, { start: "2026-03-03", end: "2026-03-05", year: 2026 });
  assert.deepEqual(parseDateRange("3-5 March 2026").value, { start: "2026-03-03", end: "2026-03-05", year: 2026 });
  assert.deepEqual(parseDateRange("Thursday, April 17th, 2026").value, { start: "2026-04-17", end: null, year: 2026 });
  assert.equal(parseDateRange("Spring 2026").value?.year, 2026);
  assert.ok(parseDateRange("TBD").tbd);
  assert.ok(parseDateRange("sometime soon").problem);
  assert.equal(parseDate("2/30/2026"), null);
  assert.equal(parseDate("46129"), "2026-04-17");
});

test("cleans money, web addresses, places and names", () => {
  assert.equal(parseMoney("$1,250.00").value, 1250);
  assert.equal(parseMoney("Free").value, 0);
  assert.equal(parseMoney("$100-$150").value, 150);
  assert.ok(parseMoney("$100-$150").problem);
  assert.equal(parseMoney("members $50, others $80, students $20").value, null);
  assert.ok(parseMoney("TBA").tbd);

  assert.equal(parseUrl("urtc.mit.edu").value, "https://urtc.mit.edu/");
  assert.equal(parseUrl("www.kennesaw.edu/x").value, "https://www.kennesaw.edu/x");
  assert.equal(parseUrl("see email").value, null);
  assert.equal(parseUrl("javascript:alert(1)").value, null);

  assert.deepEqual(parseLocation("Cambridge, MA"), { city: "Cambridge", region: "MA", country: "USA", virtual: false });
  assert.deepEqual(parseLocation("Toronto, Canada"), { city: "Toronto", region: null, country: "Canada", virtual: false });
  assert.ok(parseLocation("Online").virtual);

  assert.deepEqual(splitName("MIT Undergraduate Research Technology Conference (MIT URTC)"), {
    name: "MIT Undergraduate Research Technology Conference",
    acronym: "MIT URTC",
    year: null,
  });
  assert.deepEqual(splitName("ASA Symposium on Data Science and Statistics 2025"), {
    name: "ASA Symposium on Data Science and Statistics",
    acronym: null,
    year: 2025,
  });
  // Parenthesised words that aren't an acronym stay in the name.
  assert.equal(splitName("Gulf Coast Symposium (at Rice University)").name, "Gulf Coast Symposium (at Rice University)");
});

test("maps headers by alias and deadline type, and flags duplicates", () => {
  const map = mapColumns(
    ["Conference Name", "WEBSITE:", "Registration Date", "Abstract Submission Date", "Early Registration", "Website", "Mystery"],
    seedSnapshot().deadlineTypes,
  );
  assert.deepEqual(
    map.map((c) => c.field),
    ["name", "website", null, "deadline:abstract_submission", "deadline:early_registration", null, null],
  );
  assert.equal(map[5].duplicateOf, 1);
});

test("reads .xlsx: shared and rich strings, inline strings, date formats, gaps", () => {
  const table = readTable("legacy.xlsx", fixture("sample-legacy.xlsx"));
  assert.deepEqual(table[0], ["Conference", "Start Date", "Registration Deadline", "Fee", "Notes"]);
  assert.deepEqual(table[1], ["Analytics Day", "2026-04-17", "", "25"]);
  assert.deepEqual(table[2], []);
  assert.deepEqual(table[3], ["Symposium of Student Scholars", "2026-04-15", "March 1, 2026", "", "R&D <day>"]);
});

test("splits identity from yearly data and logs rejected and ambiguous rows", () => {
  const { plan } = sample();
  assert.equal(plan.headerRow, 3, "skips the title rows above the header");
  const row = (n: number) => plan.rows.find((r) => r.rowNumber === n)!;

  // Two ASA rows, two years: one conference, two editions.
  const asa = plan.ops.filter((o) => o.kind === "insert" && o.table === "conferences" && o.row.name === "ASA Symposium on Data Science and Statistics");
  assert.equal(asa.length, 1);
  const asaId = asa[0].kind === "insert" ? asa[0].row.id : null;
  const asaEditions = plan.ops.filter((o) => o.kind === "insert" && o.table === "conference_editions" && o.row.conference_id === asaId);
  assert.deepEqual(asaEditions.map((o) => o.kind === "insert" && o.row.year), [2025, 2026]);

  // "MIT URTC" in a later row joins the full-name conference by acronym.
  assert.equal(row(12).outcome, "unchanged");
  assert.ok(row(12).issues.some((i) => i.message.includes("by acronym")));

  // Rejected: no name, end before start.
  assert.equal(row(11).outcome, "rejected");
  assert.equal(row(13).outcome, "rejected");
  assert.match(row(13).issues[0].message, /before the start date/);

  // Unknown theme is logged and kept in notes, not dropped or invented.
  assert.ok(row(4).issues.some((i) => i.level === "warning" && i.message.includes('"IoT"')));
  const mitEdition = plan.ops.find((o) => o.kind === "insert" && o.table === "conference_editions" && o.row.start_date === "2026-10-09");
  assert.ok(mitEdition?.kind === "insert" && String(mitEdition.row.notes).includes("Fields of Interest: IoT"));
  assert.ok(mitEdition?.kind === "insert" && mitEdition.row.information_status === "needs_verification");

  // "Both" means CAC and CDSA; "Attended" becomes a planning record per center.
  const symposiumPlans = plan.ops.filter((o) => o.kind === "insert" && o.table === "planning_records" && row(6).changes.length);
  assert.ok(symposiumPlans.length >= 2);
  assert.ok(row(6).changes.includes("CAC 2026 status attended"));
  assert.ok(row(6).changes.includes("CDSA 2026 status attended"));

  // No year anywhere: conference only, yearly cells kept in its notes.
  assert.ok(row(10).issues.some((i) => i.message.startsWith("No edition year")));

  assert.deepEqual(
    { ...plan.summary },
    {
      rows: 10, imported: 7, unchanged: 1, rejected: 2, needsReview: 4,
      conferencesCreated: 6, conferencesUpdated: 0, editionsCreated: 6, editionsUpdated: 0,
      deadlinesCreated: 2, sourcesCreated: 5, planningRecordsCreated: 4,
    },
  );
});

test("re-running the same file changes nothing", () => {
  const { plan, table } = sample();
  const after = applyToSnapshot(seedSnapshot(), plan.ops);
  const again = planImport(table, after, { source: "sample.csv", newId: counter(), today: TODAY });
  assert.equal(again.ops.length, 0);
  assert.equal(again.summary.imported, 0);
});

test("only fills blanks in existing records and logs disagreements", () => {
  const snap = seedSnapshot();
  snap.conferences.push({
    id: "conf-1", name: "Analytics Day", acronym: null, organizer: "KSU School of Data Science",
    official_website: "https://analytics.example.edu/", official_domain: "analytics.example.edu",
    description: null, audience: null, orientation: null, notes: null,
  });
  snap.editions.push({
    id: "ed-1", conference_id: "conf-1", year: 2026, start_date: "2026-04-18", end_date: null, venue: null, city: null,
    region: null, country: null, format: null, edition_url: null, registration_cost: null, estimated_travel_cost: null,
    estimated_lodging_cost: null, estimated_total_cost: null, notes: "Keep me",
  });
  const table = [
    ["Conference", "Website", "Dates", "Location", "Fee", "Notes"],
    ["analytics  day", "https://www.kennesaw.edu/analytics-day", "April 17, 2026", "Kennesaw, GA", "$25", "From the old list"],
  ];
  const plan = planImport(table, snap, { source: "t.csv", newId: counter(), today: TODAY });
  const update = plan.ops.find((o) => o.kind === "update" && o.table === "conference_editions");
  assert.deepEqual(update?.kind === "update" && update.set, {
    city: "Kennesaw", region: "GA", country: "USA", registration_cost: 25, notes: "Keep me\n\nFrom the old list",
  });
  assert.ok(!plan.ops.some((o) => o.kind === "update" && o.table === "conferences"), "website already set; not overwritten");
  const messages = plan.rows[0].issues.map((i) => i.message);
  assert.ok(messages.some((m) => m.includes("The catalog's website")));
  assert.ok(messages.some((m) => m.includes("The catalog's 2026 start date")));
  assert.equal(plan.rows[0].outcome, "updated");
  assert.equal(plan.summary.conferencesUpdated, 1);
});

test("refuses a sheet with no name column", () => {
  const plan = planImport([["Foo", "Bar"], ["a", "b"]], seedSnapshot(), { source: "x.csv" });
  assert.ok(plan.fatal);
  assert.equal(plan.ops.length, 0);
});

test("writes the row log as CSV and the writes as one SQL transaction", () => {
  const { plan } = sample();
  const csv = rowLogCsv(plan);
  assert.ok(csv.startsWith('"Sheet row","Conference","Year","Outcome"'));
  assert.ok(csv.includes('"Rejected","","error","No conference name."'));
  const sql = opsToSql(plan.ops);
  assert.ok(sql.startsWith("begin;\ninsert into public.conferences"));
  assert.ok(sql.trimEnd().endsWith("commit;"));
  assert.ok(sql.includes(`'{"imported_from":"sample.csv","row":4}'::jsonb`));
  assert.equal(opsToSql([{ kind: "update", table: "conferences", id: "x", set: { notes: "it's" } }]).split("\n")[1], "update public.conferences set notes = 'it''s' where id = 'x';");
});

test("an end date alone sets the year, and contradicts a wrong one", () => {
  const head = ["Conference", "End Date", "Year"];
  const ok = planImport([head, ["Expo", "5/5/2026", ""]], seedSnapshot(), { source: "t.csv", newId: counter(), today: TODAY });
  assert.equal(ok.rows[0].year, 2026);
  assert.equal(ok.summary.editionsCreated, 1);
  const bad = planImport([head, ["Expo", "5/5/2026", "2025"]], seedSnapshot(), { source: "t.csv", newId: counter(), today: TODAY });
  assert.equal(bad.rows[0].outcome, "rejected");
});

test("a source link added to an existing record counts as a change", () => {
  const snap = seedSnapshot();
  snap.conferences.push({
    id: "conf-1", name: "Analytics Day", acronym: null, organizer: null, official_website: "https://a.example.edu/",
    official_domain: "a.example.edu", description: null, audience: null, orientation: null, notes: null,
  });
  const plan = planImport([["Conference", "Website"], ["Analytics Day", "https://a.example.edu/"]], snap, { source: "t.csv", newId: counter() });
  assert.equal(plan.ops.length, 1);
  assert.equal(plan.rows[0].outcome, "updated");
  assert.deepEqual(plan.rows[0].changes, ["added source link"]);
  assert.equal(plan.summary.imported, 1);
});

test("a planning status with no center on its row makes no planning records", () => {
  const head = ["Conference", "Center", "Year", "Attended"];
  const plan = planImport([head, ["Expo", "CAC", "2026", ""], ["Expo", "", "2026", "Yes"]], seedSnapshot(), {
    source: "t.csv",
    newId: counter(),
    today: TODAY,
  });
  assert.equal(plan.summary.planningRecordsCreated, 0);
  assert.ok(plan.rows[1].issues.some((i) => /no center/.test(i.message)));
});

test("Excel date-times in the afternoon keep their own day", async () => {
  const { excelSerialToIso } = await import("./read-table.ts");
  assert.equal(excelSerialToIso(45000), "2023-03-15");
  assert.equal(excelSerialToIso(45000.75), "2023-03-15");
  assert.equal(parseDate("45000.75"), "2023-03-15");
});

test("a deadline with no year lands before the conference, not after it", () => {
  const head = ["Conference", "Dates", "Registration Deadline"];
  const plan = planImport([head, ["Expo", "March 3-5, 2027", "Dec 1"]], seedSnapshot(), { source: "t.csv", newId: counter(), today: TODAY });
  const dues = plan.ops.flatMap((o) => (o.kind === "insert" && o.table === "deadlines" ? [o.row.due_date] : []));
  assert.deepEqual(dues, ["2026-12-01"]);
});

test("roles that can't plan budgets get a warning instead of a failing planning insert", () => {
  const head = ["Conference", "Center", "Year", "Attended"];
  const plan = planImport([head, ["Expo", "CAC", "2026", "Yes"]], seedSnapshot(), { source: "t.csv", newId: counter(), today: TODAY, canPlan: false });
  assert.equal(plan.summary.planningRecordsCreated, 0);
  assert.ok(!plan.ops.some((o) => o.table === "planning_records"));
  assert.ok(plan.rows[0].issues.some((i) => /can't record planning/.test(i.message)));
});
