import { test } from "node:test";
import assert from "node:assert/strict";
import { extractConferenceInfo, findDate, findDateRanges, pageText } from "./extract.ts";
import { checkUrl, isPublicAddress } from "./url-safety.ts";
import { acceptByDefault, EDITION_FIELDS, fieldDef, InvalidValue, parseReviewedValue, sameValue, writeCheck } from "./review.ts";

// ---------------------------------------------------------------------------
// URL safety (SCRUM-36)
// ---------------------------------------------------------------------------

test("public addresses pass, private and reserved ones don't", () => {
  for (const ip of ["8.8.8.8", "151.101.1.69", "2606:4700::6810:85e5", "2001:4860:4860::8888"]) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::",
    "not-an-ip",
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  assert.equal(isPublicAddress("172.32.0.1"), true);
  assert.equal(isPublicAddress("::ffff:8.8.8.8"), true);
});

test("checkUrl allows public http(s) pages and refuses the rest", () => {
  assert.equal(checkUrl("https://conf.example.org/2027#dates").toString(), "https://conf.example.org/2027");
  assert.equal(checkUrl("http://icse2027.org:443/").hostname, "icse2027.org");
  for (const bad of [
    "ftp://conf.example.org",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "http://localhost:3000",
    "http://intranet/",
    "http://printer.local/",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.5/",
    "https://user:pw@conf.example.org/",
    "https://conf.example.org:8443/",
    "not a url",
  ]) {
    assert.throws(() => checkUrl(bad), Error, bad);
  }
});

// ---------------------------------------------------------------------------
// Extraction (SCRUM-37)
// ---------------------------------------------------------------------------

const JSON_LD_PAGE = `<!doctype html><html><head>
<title>ICSE 2027 | International Conference on Software Engineering</title>
<meta property="og:description" content="The premier software engineering conference.">
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"ACM"},{
  "@type":"EducationEvent","name":"ICSE 2027",
  "startDate":"2027-05-15T09:00","endDate":"2027-05-21",
  "eventAttendanceMode":"https://schema.org/MixedEventAttendanceMode",
  "location":{"@type":"Place","name":"Rio Centro","address":{"@type":"PostalAddress","addressLocality":"Rio de Janeiro","addressCountry":{"@type":"Country","name":"Brazil"}}},
  "organizer":{"@type":"Organization","name":"ACM &amp; IEEE"}
}]}
</script></head><body>
<h2>Important dates</h2>
<ul><li>Abstract submission deadline: August 22, 2026</li>
<li>Full paper submission: August 29, 2026</li>
<li>Author notification: December 5</li>
<li>Camera-ready due 2027-02-01</li></ul>
<p>Registration closes April 30</p>
</body></html>`;

function byField(page: string, url = "https://conf.icse-conferences.org/2027") {
  const { candidates } = extractConferenceInfo(page, url, { today: "2026-10-07" });
  return Object.fromEntries(candidates.map((c) => [`${c.target}.${c.field}`, c]));
}

test("JSON-LD Event data is read first, with the highest confidence", () => {
  const c = byField(JSON_LD_PAGE);
  assert.equal(c["conferences.name"].value, "International Conference on Software Engineering", "an acronym-only event name defers to the title");
  assert.equal(c["conference_editions.edition_label"].value, "ICSE 2027");
  assert.equal(c["conferences.acronym"].value, "ICSE");
  assert.equal(c["conference_editions.start_date"].value, "2027-05-15");
  assert.equal(c["conference_editions.start_date"].confidence, 0.9);
  assert.equal(c["conference_editions.end_date"].value, "2027-05-21");
  assert.equal(c["conference_editions.year"].value, 2027);
  assert.equal(c["conference_editions.format"].value, "hybrid");
  assert.equal(c["conference_editions.venue"].value, "Rio Centro");
  assert.equal(c["conference_editions.city"].value, "Rio de Janeiro");
  assert.equal(c["conference_editions.country"].value, "Brazil");
  assert.equal(c["conferences.organizer"].value, "ACM & IEEE");
  assert.equal(c["conferences.description"].value, "The premier software engineering conference.");
  assert.equal(c["conference_editions.edition_url"].value, "https://conf.icse-conferences.org/2027");
  assert.equal(c["conference_editions.region"], undefined, "fields the page doesn't state stay out");
});

test("deadlines come from labelled lines, and a missing year is the one before the conference", () => {
  const c = byField(JSON_LD_PAGE);
  assert.equal(c["deadlines.abstract_submission"].value, "2026-08-22");
  assert.equal(c["deadlines.full_paper_submission"].value, "2026-08-29");
  assert.equal(c["deadlines.acceptance_notification"].value, "2026-12-05");
  assert.equal(c["deadlines.camera_ready"].value, "2027-02-01");
  assert.equal(c["deadlines.final_registration"].value, "2027-04-30");
  assert.match(c["deadlines.abstract_submission"].evidence, /Abstract submission deadline/);
});

test("without JSON-LD, the title and the first date range in the text are used", () => {
  const page = `<html><head><title>Welcome - SECYB 2027 &ndash; Southeast Conference on Cybersecurity</title>
  <meta name="description" content="Annual regional cybersecurity meeting."></head>
  <body><header>Join us June 30 &ndash; July 2, 2027 in Atlanta, GA. A hybrid conference.</header>
  <p>Last year: June 3-5, 2025</p><p>Paper submission deadline: March 1, 2027</p></body></html>`;
  const c = byField(page, "https://secyb.example.org/");
  assert.equal(c["conferences.name"].value, "Southeast Conference on Cybersecurity");
  assert.equal(c["conferences.acronym"].value, "SECYB");
  assert.equal(c["conference_editions.edition_label"].value, "SECYB 2027");
  assert.equal(c["conference_editions.start_date"].value, "2027-06-30");
  assert.equal(c["conference_editions.end_date"].value, "2027-07-02");
  assert.equal(c["conference_editions.start_date"].confidence, 0.5);
  assert.equal(c["conference_editions.format"].value, "hybrid");
  assert.equal(c["conferences.description"].value, "Annual regional cybersecurity meeting.");
  assert.equal(c["deadlines.full_paper_submission"].value, "2027-03-01");
});

test("an empty or unrelated page yields only the URL", () => {
  const c = byField("<html><body><p>Page not found</p></body></html>", "https://example.org/x");
  assert.deepEqual(Object.keys(c), ["conference_editions.edition_url"]);
});

test("broken JSON-LD is skipped, scripts and styles never reach the text", () => {
  const page = `<script type="application/ld+json">{not json</script><script>var d="June 1-2, 2027"</script><style>.x{}</style><p>Hello</p>`;
  assert.equal(pageText(page), "Hello");
  assert.equal(byField(page)["conference_editions.start_date"], undefined);
});

test("date helpers", () => {
  assert.deepEqual(
    findDateRanges("held 9–12 June 2027, then 2028-01-03 to 2028-01-05").map((r) => [r.start, r.end]),
    [
      ["2027-06-09", "2027-06-12"],
      ["2028-01-03", "2028-01-05"],
    ],
  );
  assert.deepEqual(findDateRanges("Feb 30-31, 2027"), [], "impossible dates are dropped");
  assert.deepEqual(findDate("due by 1st March 2027"), { month: 2, day: 1, year: 2027 });
  assert.deepEqual(findDate("Sept. 15"), { month: 8, day: 15, year: null });
  assert.equal(findDate("no date here"), null);
});

// ---------------------------------------------------------------------------
// Review rules (SCRUM-42/44)
// ---------------------------------------------------------------------------

test("recorded values are only replaced on purpose, and never when the record moved on", () => {
  assert.equal(acceptByDefault(null, "2027-05-15"), true, "filling a blank is ticked");
  assert.equal(acceptByDefault("2027-05-14", "2027-05-15"), false, "replacing a recorded value starts unticked");
  assert.equal(writeCheck({ accepted: false, currentAtExtraction: null, currentNow: null }), "skip");
  assert.equal(writeCheck({ accepted: true, currentAtExtraction: "2027-05-14", currentNow: "2027-05-14" }), "write");
  assert.equal(writeCheck({ accepted: true, currentAtExtraction: null, currentNow: "Atlanta" }), "stale");
  assert.equal(writeCheck({ accepted: true, currentAtExtraction: 2027, currentNow: "2027" }), "write");
  // A retry after an approval that stopped part way finds its own value there.
  assert.equal(writeCheck({ accepted: true, currentAtExtraction: null, currentNow: "Atlanta", writing: "Atlanta" }), "write");
  assert.equal(writeCheck({ accepted: true, currentAtExtraction: null, currentNow: "Atlanta", writing: "Boston" }), "stale");
  assert.equal(sameValue("https://icse.org/2027/", "https://icse.org/2027"), true);
  assert.equal(sameValue("https://icse.org/", "https://icse.org"), true);
  assert.equal(sameValue("", null), true);
});

test("reviewed values are validated by field type", () => {
  assert.equal(parseReviewedValue(EDITION_FIELDS.year, " 2027 "), 2027);
  assert.equal(parseReviewedValue(EDITION_FIELDS.start_date, ""), null);
  assert.equal(parseReviewedValue(EDITION_FIELDS.format, "hybrid"), "hybrid");
  assert.throws(() => parseReviewedValue(EDITION_FIELDS.year, "27"), InvalidValue);
  assert.throws(() => parseReviewedValue(EDITION_FIELDS.start_date, "May 15"), InvalidValue);
  assert.throws(() => parseReviewedValue(EDITION_FIELDS.format, "outdoors"), InvalidValue);
  assert.throws(() => parseReviewedValue(EDITION_FIELDS.edition_url, "javascript:alert(1)"), InvalidValue);
  assert.equal(fieldDef("deadlines", "camera_ready", "Camera-Ready Submission")?.kind, "date");
  assert.equal(fieldDef("conferences", "official_domain"), null, "only reviewable fields");
});
