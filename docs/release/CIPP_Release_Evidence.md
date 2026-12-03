# CIPP v1.0.0 Release Evidence

Checked on 2026-12-02 on release PR #33 (https://github.com/nlabib/SWE-Capstone-Project/pull/33): main through PR #32 plus the release changes. Raw logs are kept with the release package (final-closure/evidence).

## Final test results

| Check | Command | Result | Log |
| --- | --- | --- | --- |
| Unit tests | `npm test` | **160 of 160 pass**, 0 fail, 32 test files, about 2 s | evidence/unit-tests.txt |
| Coverage | `npm run test:coverage` | 85.1% lines, 86.9% branches, 82.1% functions of the business-logic modules the tests load (UI pages are tested by hand, not counted) | evidence/coverage.txt |
| Database | `npm run test:db` (PostgreSQL) | All 15 migrations apply to an empty database; sign-up trigger makes the first user admin and the next a pending viewer | evidence/db-migrations-and-rls.txt |
| Row level security | `scripts/ci/rls-checks.sql` (new) | Pass. Signed-out visitor sees nothing; pending account sees nothing; viewer reads the catalog but can't add or edit, can't read the audit log, can't make themselves admin; admin can add and edit; unknown calendar token returns nothing. Verified the check fails when RLS is turned off | evidence/db-migrations-and-rls.txt |
| Lint | `npm run lint` | 0 errors, 0 warnings | evidence/lint.txt |
| Type check | `npm run typecheck` | 0 errors (TypeScript 5.9.3, strict) | evidence/typecheck.txt |
| Production build | `npm run build` | Succeeds, Next.js 16.4.6 | evidence/build.txt |
| Dependency audit | `npm audit` | **0 vulnerabilities** (all and production-only) | evidence/npm-audit.txt |
| Clean install | `npm ci` | Succeeds from the lockfile | evidence/versions.txt |

The same lint, typecheck, test, build and database checks run in GitHub Actions on every pull request and push to `main`; both jobs are required before merging.

Test areas covered: roles and permissions, safe sign-in redirects, the intake fetcher (private-address refusal, redirects, size and time limits), rule and AI extraction (AI values must quote the page), shared-host conference matching, duplicate detection, budgets, total cost and lowest-cost comparison, metrics formulas, quality warnings, joint planning, keyword recommendations, catalog search, deadline alert windows, escalations, report scheduling and CSVs, .ics calendars, email, webhook and SMS (Twilio) senders, the legacy importer, system checks and audit labels.

## Scope decisions in this release

- FR-41 messaging: a Twilio SMS sender was added beside the Teams/Slack webhook (`src/lib/messaging/sms.ts`, 5 tests). On 2026-12-02 the team marked Teams/Slack alerts and text messages as **outside the agreed scope**: both are built, tested and documented, and work once their settings are added, but the release doesn't depend on them.
- Email stays in scope and is set up on the live site.
- Closure matrix totals (after the live keys were set on 2026-12-02): 37 Complete, FR-01 waiting on the sponsor's spreadsheet, FR-10 waiting on weights, FR-21 partly confirmed, FR-41 out of scope but built.

## Defect status

| Source | Found | Fixed | Open |
| --- | --- | --- | --- |
| Bug hunt, 2026-10-11 (SCRUM-106 to 130) | 25 | 25 (PR #22) | 0 |
| UX audit, 2026-11-21 | Quick search and layout issues | All (PR #30, #31) | 0 |
| Live testing for the user manual, 2026-11-22 | 4 (shared-host match, recommend form, Discover error layout, Admin/Papers wording) | 4 (PR #32) | 0 |
| Release audit, 2026-12-02 | 3 code issues + 3 vulnerable dependencies (below) | 6 (PR #33) | 0 |

No known open defects at release. Items still open are sponsor decisions and missing data, not defects; see the closure matrix.

## Security and quality checks (release audit)

Fixed in this release:

1. **Next.js 16.3.8 critical advisories** (image-optimizer RCE, `use cache` issues, Server Actions DoS and others). Upgraded to 16.4.6 with `eslint-config-next` 16.4.6.
2. **nodemailer** address-parser advisories (moderate): 10.6.2. **zod** memory exhaustion (high, transitive): 4.6.7. **cross-spawn, minimatch** (dev tooling): fixed by `npm audit fix`.
3. **Open redirect after sign-in:** `/login?next=/%09/evil.example` passed the old check because browsers drop the tab and read `//evil.example`. `safeNextPath` now refuses control characters and backslashes; regression tests added.
4. **LIKE wildcards in intake matching:** a page whose acronym contained `%` or `_` could match a different conference. Values are escaped now (`src/lib/like.ts`), with tests.
5. **Security headers:** anti-framing (`X-Frame-Options: DENY`, `frame-ancestors 'none'`), `nosniff`, referrer policy, permissions policy and HSTS on every response; `X-Powered-By` removed.

Checked and found sound: every server action starts with a role or permission check; cron routes compare `CRON_SECRET` in constant time and refuse when it is unset; CSV exports neutralize spreadsheet formulas; catalog search strips PostgREST filter syntax; calendar feeds go through a security-definer function keyed by a resettable secret token; the page fetcher blocks private, loopback and link-local addresses at connect time. A scan of the whole git history found no committed keys (only a fake test value); `.env*` is git-ignored except `.env.example`.

Not run from here: Supabase's own Security Advisor on the live database (this session has no access). Run it in the Supabase dashboard (Advisors > Security Advisor) before handoff and record the result.

## Release readiness

| Item | State |
| --- | --- |
| Version | 1.0.0 in `package.json`, `CHANGELOG.md` |
| README a new evaluator can follow (build, run, test, deploy) | Done |
| Configuration example without secrets | `.env.example` |
| Dependencies and versions | `package.json`, `package-lock.json`, `.nvmrc`, `engines`, versions table in README |
| License and ownership | `LICENSE`, README "Ownership, license and handoff" |
| CI required checks | 2 jobs, both pass |
| Release tag and ZIP | `v1.0.0` tag and `CIPP_v1.0.0_source.zip` once the release PR merges |
| Live deployment | https://swe-capstone-project.vercel.app (auto-deploys from `main`); v1.0.0 deployed 2026-12-02 |
| Live Admin > System checks (after deploy) | 29 pass; only the 2 out-of-scope extras (team chat, text messages) not set up |
| PR #33 | Merged 2026-12-02 (merge 58f9491); CI on main green |
