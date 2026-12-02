# CIPP Requirements Closure Matrix (v1.0.0)

Release v1.0.0, 2026-12-02. Source of requirements: SDS v4 Section 7 (41 functional requirements) and 7.2 (non-functional). Status was checked against the code in the release (PR #33), not copied from the SDS.

## Summary

| Status | Count |
| --- | --- |
| Complete | 34 |
| Complete; needs key | 3 |
| Built; waits on sponsor data | 1 |
| Built; weights pending | 1 |
| Partly complete | 1 |
| Out of scope; built as optional extra | 1 |
| **Total** | **41** |

Status meanings: **Complete** works end to end. **Complete; needs key** is built and tested and shows "needs API key" or "not set up" until a setting is added. **Built; waits on sponsor data / weights pending** is built and tested but needs the sponsor's data or values. **Partly complete** has a documented piece still awaiting the sponsor. **Out of scope; built as optional extra** was agreed to be outside this release but is built, tested and works once configured.

## Functional requirements

| ID | Requirement | Status | Where | Tests | Evidence | Residual gap / owner |
| --- | --- | --- | --- | --- | --- | --- |
| FR-01 | Migrate/normalize the legacy CAC conference list; identity separate from yearly data | Built; waits on sponsor data | Admin > Import legacy list | legacy-import.test.ts (17) | SCRUM-27/28/29; PR #12 | Sponsor to supply CAC Conference List 2026.xlsx; then dry run and import (owner: sponsor + maintainer) |
| FR-02 | Centralized Conference Catalog | Complete | Catalog (/catalog), sortable columns, Ctrl+K quick search | search.test.ts | SCRUM-31/99; PR #2, #26, #30 | None |
| FR-03 | Separate Conference Edition records by year, history preserved | Complete | Edition pages | CI migration check | SCRUM-32; PR #3 | None |
| FR-04 | Information Status (Not Researched ... Needs Verification) | Complete | Edition form, catalog badges | domain.test.ts | SCRUM-33 | None |
| FR-05 | Monitor known conference websites | Complete | Discover > Check by website; daily site recheck | intake.test.ts, recheck.test.ts | SCRUM-35/41; PR #16 | None |
| FR-06 | Bounded theme-based discovery | Complete; needs key | Discover > Search by theme | search.test.ts, sources.test.ts | SCRUM-39/131; PR #18, #27 | BRAVE_SEARCH_API_KEY not set live; WikiCFP/Google links shown instead |
| FR-07 | Manual recommendations and URL submission | Complete | Discover > Recommend | intake.test.ts, sources.test.ts | SCRUM-40/131; PR #16, #27, #32 | None |
| FR-08 | Source URL, verification date/status, provenance | Complete | Sources on conference, edition, review pages | intake.test.ts | SCRUM-43 | None |
| FR-09 | Configurable themes, multiple per conference | Complete | Admin > Lists | lists.test.ts | SCRUM-46; PR #9 | None |
| FR-10 | Center-specific Conference Selection Framework | Built; weights pending | Evaluate & Plan; Admin > Criteria & alerts | decision.test.ts | SCRUM-48/67 | Robin and center directors to set criteria weights |
| FR-11 | Decision-support view (cost, deadlines, history, status) | Complete | Decision summary card on conference page | decision.test.ts | SCRUM-49; PR #17 | None |
| FR-12 | Configurable planning workflow/statuses | Complete | Evaluate & Plan; Admin > Lists | lists.test.ts | SCRUM-50 | Final status terms to confirm with sponsor |
| FR-13 | Budget planning by category, funding, attendees, period | Complete | Evaluate & Plan budget summary | budget.test.ts | SCRUM-51/52; PR #16 | Fiscal vs academic period definition to confirm |
| FR-14 | Multiple deadline types per edition | Complete | Deadlines; edition page | search.test.ts | SCRUM-53 | None |
| FR-15 | Configurable in-app deadline alerts (90/60/30/14/7) | Complete | Dashboard, Deadlines; daily alert job | schedule.test.ts, escalation.test.ts | SCRUM-54; PR #12 | None |
| FR-16 | New-conference notifications by center/theme | Complete | Daily alert job | escalation.test.ts | SCRUM-55 | None |
| FR-17 | Recurring director email reports | Complete; needs key | Reports; Admin > Alerts & report emails | reports.test.ts, sender.test.ts | SCRUM-56/57; PR #12, #21 | In scope. Email (SMTP Gmail app password) being set up by the team; cadence to confirm with directors |
| FR-18 | CSV attached to each director report | Complete | Report job | reports.test.ts | SCRUM-58 | None |
| FR-19 | Manual filtered CSV export | Complete | Reports > Export | reports.test.ts | SCRUM-59/105 | None |
| FR-20 | Standardized Outcome Reports | Complete | Outcomes | metrics.test.ts | SCRUM-60 | None |
| FR-21 | Sponsor-defined success/outcome measures | Partly complete | Metrics (Appendix G formulas); Outcomes | metrics.test.ts | SCRUM-70/88 | Research-benefit score weights and final outcome fields await sponsor |
| FR-22 | Historical intelligence across editions | Complete | Conference page history; Outcomes | decision.test.ts | SCRUM-62 | None |
| FR-23 | Follow-up tracking (action, owner, due, status) | Complete | Outcomes > Follow-ups | manual | SCRUM-61 | Manual acceptance only (no unit test) |
| FR-24 | Six sponsor roles + read-only; RLS | Complete | Login, sign-up with approval, Admin > Users | roles.test.ts (7), scripts/ci/rls-checks.sql | SCRUM-24/25/26/76; PR #1, #5, #9, #15 | None |
| FR-25 | AI/structured extraction as assistance only; human review | Complete; needs key | Review queue /discover/review/<id> | ai.test.ts (15), intake.test.ts | SCRUM-36/37/38/42/44; PR #20, #24, #28 | Confirm KSU policy on sending public page text to NVIDIA |
| FR-26 | Sponsor's conference database fields | Complete | Conference and edition forms | CI migration check | SCRUM-77; PR #15 | None |
| FR-27 | Advanced search and filtering | Complete | Catalog filters | search.test.ts (9) | SCRUM-78 | None |
| FR-28 | Recommend conferences by keyword match | Complete | Catalog > Match my abstract | recommend.test.ts | SCRUM-79 | None |
| FR-29 | Ten milestones with countdowns; .ics export | Complete | Deadlines; .ics download and subscription links | ics.test.ts, calendar.test.ts, rls-checks.sql | SCRUM-81/82/91; PR #18 | None |
| FR-30 | Alert when dates, venue or fees change | Complete | Change alerts in alert job | CI migration check | SCRUM-81 | None |
| FR-31 | Escalation reminders to supervisors/coordinators | Complete | Escalation rules; Deadlines > Mark done | escalation.test.ts | SCRUM-90; PR #18 | Emails need email settings |
| FR-32 | Total-cost formula (visa, transport, APC, discounts, FX) | Complete | Evaluate & Plan | costs.test.ts | SCRUM-83 | Currency exchange-rate source to confirm |
| FR-33 | Funding sources with limits and utilization | Complete | Evaluate & Plan; Metrics | budget.test.ts, metrics.test.ts | SCRUM-83 | None |
| FR-34 | Estimated vs actual expenses, reimbursement status | Complete | Evaluate & Plan | manual | SCRUM-84 | Manual acceptance only (no unit test) |
| FR-35 | Lowest-cost conference meeting requirements | Complete | Evaluate & Plan > Cost comparison | costs.test.ts | SCRUM-84 | None |
| FR-36 | Paper tracking (submitted ... indexed) | Complete | Papers | metrics.test.ts | SCRUM-85 | None |
| FR-37 | Participation requests with supervisor/coordinator approval | Complete | Participation | roles.test.ts | SCRUM-86 | Self-approval blocked in DB |
| FR-38 | Joint planning across centers | Complete | Joint planning (/joint) | joint.test.ts | SCRUM-87 | None |
| FR-39 | Quality checklist and predatory warnings | Complete | Conference page and catalog | quality.test.ts | SCRUM-80 | Default thresholds to confirm with Robin |
| FR-40 | Metrics dashboard with formulas and CSV | Complete | Metrics; metrics in director emails | metrics.test.ts, reports.test.ts | SCRUM-88/89 | None |
| FR-41 | Optional SMS/messaging behind provider interface (SDS: later iteration) | Out of scope; built as optional extra | Teams/Slack webhook digest and Twilio text messages; Admin > System checks | chat.test.ts, sms.test.ts (5) | SCRUM-91; PR #18, #33 | Outside the agreed scope (user decision 2026-12-02). Built and tested; works once ALERTS_WEBHOOK_URL or TWILIO_* + SMS_TO are set. No provider committed by the sponsor. |

## Non-functional requirements

| ID | Requirement | Status | Evidence | Residual gap |
| --- | --- | --- | --- | --- |
| NFR-Security | Auth, role checks in app and RLS, server-only secrets, SSRF-safe fetcher | Complete | roles.test.ts, intake.test.ts, rls-checks.sql; npm audit 0 | Supabase security advisor not run from this session (no access); run in dashboard |
| NFR-Accessibility | WCAG 2.1 AA targets where practical | Complete | UI passes PR #13/#14/#23/#30; manual review | No automated accessibility audit |
| NFR-Responsive | Phone layouts on every main screen | Complete | PR #23, #30; ui-improvements screenshots | None |
| NFR-Traceability | Protected main, PR + 2 CI checks, versioned migrations, audit log | Complete | .github/workflows/ci.yml; audit.test.ts | None |
| NFR-Reliability | Jobs logged, alerts de-duplicated, providers skipped not failed | Complete | run.test.ts, schedule.test.ts, sender.test.ts | None |

## Approved changes from the original scope

- 2026-10-06: sponsor business justification ("CCSE Conference Planner BusJus.docx") added FR-26 to FR-41 and six roles (SDS v3, PR #15).
- 2026-10-11: email through any SMTP mailbox instead of requiring Resend (user decision, PR #21).
- 2026-10-12: AI extraction moved to NVIDIA hosted free models, Claude as fallback (user decision, PR #24, #28).
- 2026-10-28: sponsor's listing sites linked on Discover as leads only; listing pages refused as sources (Robin's email, PR #27).
- FR-31 escalations and FR-41 messaging were marked "later iteration" in the SDS and were delivered early (FR-41 partly).

## Residual gaps to close with the sponsor

1. Supply CAC Conference List 2026.xlsx and run the import (FR-01). Owner: Robin Moss, then the maintainer.
2. Set selection-framework weights and research-benefit weights (FR-10, FR-21). Owner: Robin and center directors.
3. Confirm quality-warning thresholds, planning-status terms, budget period and exchange-rate source (FR-39, FR-12, FR-13, FR-32). Owner: Robin.
4. Configure email (SMTP mailbox or Resend) on the live site so director reports and alert emails send (FR-17, FR-31). Owner: deployment owner.
5. Out of scope, optional: Teams/Slack alerts and Twilio text messages (FR-41) are built and documented; turn them on only if the sponsor wants them (set ALERTS_WEBHOOK_URL or TWILIO_* + SMS_TO). Owner: sponsor, if wanted.
6. Confirm KSU policy allows sending public conference-page text to the AI provider (FR-25). Owner: Robin, KSU IT.
7. Optional key: BRAVE_SEARCH_API_KEY for theme search (FR-06).
