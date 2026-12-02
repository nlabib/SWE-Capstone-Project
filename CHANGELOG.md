# Changelog

## v1.0.0 (2026-12-02): final capstone release

The release handed to the sponsor. It covers all 41 functional requirements of the SDS v4; requirements still waiting on sponsor data or decisions are listed under "Known limitations".

### Changed in this release

- Text-message alerts (FR-41, optional extra outside the agreed scope): each alert run's digest can be texted through Twilio to the numbers in `SMS_TO`, alongside the Teams/Slack webhook (also an optional extra). Both work once their settings are added. Admin > System checks and Admin > Alerts show whether they are set up; the test button sends a test message.
- Security: upgraded Next.js and `eslint-config-next` to 16.4.6 (fixes the critical Next.js image-optimizer and `use cache` advisories), nodemailer to 10.6.2 and zod to 4.6.7. `npm audit` now reports 0 vulnerabilities.
- Security: sign-in redirects refuse backslashes and control characters, so a crafted `next=` link can't send someone to another site after signing in.
- Security: conference matching during intake escapes `%` and `_`, so a page's name or acronym can't act as a wildcard.
- Security: every response sends anti-framing, `nosniff`, referrer-policy and HSTS headers; the `X-Powered-By` header is off.
- Tests: CI's database job now checks row level security for a signed-out visitor, a pending account, a viewer and an admin. New `npm run test:coverage` and `npm run test:db` scripts.
- Docs: new README for building, running, testing and deploying from scratch; the previous README moved to `docs/operations.md`; `LICENSE` and this changelog added; `.env.example` lists the current default AI models.

### Delivered before this release (merged pull requests)

| PRs | Date (2026) | What |
| --- | --- | --- |
| #1, #5, #9 | Oct 4-5 | Sign-in and roles; sign-up with admin approval; user management; editable lists |
| #3, #6 | Oct 4-5 | Database schema, row level security, triggers, seed data |
| #2, #4, #7 | Oct 4-5 | App shell and every screen on real data |
| #8 | Oct 5 | CI: lint, typecheck, tests, build, migration check |
| #12 | Oct 5 | Legacy import; deadline alerts and director report emails |
| #13, #14 | Oct 5-6 | UI polish |
| #15 | Oct 6 | Sponsor business justification: six roles, papers, participation, joint planning, quality, costs, metrics |
| #16 | Oct 8 | URL intake with reviewer approval, change history, duplicate warning, budget summary, Admin criteria and alerts, daily site recheck |
| #17 | Oct 9 | Decision summary card |
| #18 | Oct 11 | Escalation reminders, calendar subscription links, team-chat webhook, theme search |
| #20 | Oct 11 | AI-assisted extraction |
| #21 | Oct 12 | Email over SMTP |
| #22 | Oct 12 | Bug-hunt fixes (25 defects, SCRUM-106 to 130) |
| #23 | Oct 12 | Phone layouts and long pages |
| #24, #28 | Oct 12, Nov 6 | AI extraction on NVIDIA hosted models |
| #25 | Oct 12 | Admin > System checks |
| #26, #27 | Oct 28 | Sortable catalog; sponsor's listing sites on Discover |
| #30, #31 | Nov 21-22 | Ctrl+K quick search, overdue deadlines on the dashboard, conference page layout |
| #32 | Nov 22 | Path-aware conference matching on shared hosts; fixes found while writing the user manual |

### Known limitations

- The legacy `CAC Conference List 2026.xlsx` has not been supplied; the importer is built and tested (FR-01).
- Selection-framework weights (Admin > Criteria & alerts) and report cadence are configurable but still need sponsor values (FR-10, FR-17). Research-benefit weights (`BENEFIT_WEIGHTS` in `src/lib/metrics.ts`) and quality-warning thresholds are documented defaults until the sponsor confirms them (FR-21, FR-39).
- Email (in scope), theme search and AI extraction need their keys set in the deployment; without them the app shows "not set up" or "needs API key".
- Out of scope, built as optional extras: Teams/Slack alert posts (`ALERTS_WEBHOOK_URL`) and Twilio text messages (`TWILIO_*`, `SMS_TO`). They work once configured; the sponsor has not committed to either channel.
- KSU single sign-on is not integrated; sign-in is Supabase email and password.
