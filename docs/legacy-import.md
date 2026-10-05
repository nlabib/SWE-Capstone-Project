# Legacy conference list import

The sponsor's `CAC Conference List 2026.xlsx` is seed data, not the new schema (SDS 4.2, FR-01). This importer reviews it, normalizes it, splits Conference identity from Conference Edition data, and loads it. It can be re-run safely.

- **In the app:** Admin → Import legacy list (`/admin/import`). Run a dry run, read the row log, then press Import.
- **From a terminal:** `npx tsx scripts/legacy-import.ts "CAC Conference List 2026.xlsx"` (dry run). Add `--commit` to import, `--sql import.sql` to write the import as one SQL transaction for the Supabase SQL editor, and `--year 2026` to file rows with no year under that year. It needs `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, or `--snapshot` with the JSON from `--print-snapshot-sql`.

Code: `src/lib/legacy-import/` (`columns.ts` is the field map, `normalize.ts` the cleanup rules, `plan.ts` the matching and diffing). Tests: `npm test`.

## Field mapping

Headers match case-insensitively, ignoring punctuation. The real sheet's headers weren't available when this was written, so the aliases are the common spellings; add any the sheet uses to `columns.ts`.

| Legacy column (any of) | Goes to | Cleanup |
| --- | --- | --- |
| Conference, Conference Name, Name, Event, Title | `conferences.name` | Whitespace collapsed. A trailing or leading year ("… 2026") moves to the edition year. A trailing acronym in brackets ("… (MIT URTC)") moves to `acronym`. |
| Acronym, Abbreviation | `conferences.acronym` | |
| Organizer, Host, Sponsor, Society | `conferences.organizer` | |
| Website, URL, Link, Homepage | `conferences.official_website`, `official_domain`; a `source_evidence` row | `https://` added to bare domains. Not a web address → notes. |
| Center, Centers, Center Association | `conference_center_interests` (relevance Potential) | Matches center code or name; "Both" = CAC and CDSA. Unknown → notes. |
| Theme, Category, Field(s) of Interest, Topic, Research Area | `conference_themes` | Split on `;` `,` `|`. Matches theme names plus common aliases (AI, Data Analytics, Statistics, Security…). Unknown themes are not created → notes; add them in Admin and re-run. |
| Description, Audience, Orientation/Type | `conferences.*` | |
| Year, Edition Year | `conference_editions.year` | Otherwise from the name, then the dates, then the optional default year. |
| Dates, Date, Conference Dates | `start_date`, `end_date` | "Oct 9-11, 2026", "Mar 30 - Apr 2, 2026", "Dec 30 - Jan 2, 2027", "3/3/2026-3/5/2026", ISO, Excel dates. TBD/TBA → edition marked Not Yet Published. "Spring 2026" gives only the year. |
| Start Date, End Date | `start_date`, `end_date` | Same date formats. |
| Location, Place | `city`, `region`, `country` | "City, ST" → US state and USA; "City, Country"; "Virtual"/"Online" → format Virtual. Separate City/State/Country columns win. |
| Venue, City, State/Region, Country | `conference_editions.*` | |
| Format, Modality | `format` | in person / virtual / hybrid. |
| Edition URL, Event Website | `edition_url`; a `source_evidence` row | |
| Registration Fee, Fee, Cost | `registration_cost` | "$1,250", "Free" = 0, a range uses the higher amount (logged). |
| Travel, Lodging, Total/Estimated Cost | `estimated_*_cost` | |
| Registration Deadline, Early Registration, Submission/Paper Deadline, CFP, Abstract Deadline, Lecturer Submission, Hotel Deadline, or any deadline type's label | `deadlines` (Unverified) | Date formats above; "March 1" uses the edition year. |
| Status, Planning Status, Attended | `planning_records` per center | Yes/Attended → Attended; a planning status label or code; No → nothing. Needs a center. |
| Notes, Comments | edition notes (conference notes if no year) | |
| Anything else | notes, as "Column: value" | Listed as "Not recognised" in the mapping table. |

## Rules

- Rows for the same conference in different years become one conference with one edition per year. Rows are matched to each other and to the catalog by name (same rule as `conferences.normalized_name`), then by acronym. Website domains are not used for matching, because many KSU events share `kennesaw.edu`.
- Existing records only get empty fields filled. Where the sheet and the catalog differ, the catalog's value stays and the row is flagged for review. Themes, centers, deadlines, sources and planning records are only added, never removed. Notes are appended once.
- Within the file, the first row with a value wins; later rows that disagree are flagged.
- Rejected (not imported): no name; end date before start date; a year that contradicts the dates; an acronym that matches more than one conference.
- Needs review (imported, with warnings): anything that went to notes, unknown themes or centers, ranges, conflicts, "attended" on a future edition, a planning status with no center.
- New editions are Needs Verification and new deadlines and sources Unverified, so they go through human verification against official sources (FR-08).
- The row log (Download CSV on the page, or `<file>.import-log.csv` from the script) lists every row with its result and issues.
