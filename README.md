# CCSE CIPP: Conference Intelligence & Planning Platform

A web application for Kennesaw State University's College of Computing and Software Engineering (CCSE) that helps the CAC and CDSA centers discover conferences, keep a verified catalog of them, plan and budget attendance, track deadlines, papers and participation, and report outcomes and metrics to directors.

- **Release:** v1.0.0 (see [CHANGELOG.md](CHANGELOG.md))
- **Live deployment:** https://swe-capstone-project.vercel.app
- **Design document:** CCSE CIPP Software Design Specification v4 (SDS), 41 functional requirements. Requirement-by-requirement status is in [docs/release/CIPP_Requirements_Closure_Matrix.md](docs/release/CIPP_Requirements_Closure_Matrix.md).
- **How each part works:** [docs/operations.md](docs/operations.md). Legacy spreadsheet import: [docs/legacy-import.md](docs/legacy-import.md).
- **User manual:** [docs/user-manual/CIPP_User_Manual.pdf](docs/user-manual/CIPP_User_Manual.pdf). **Handoff document:** [docs/handoff/CIPP_Final_Handoff_Document.pdf](docs/handoff/CIPP_Final_Handoff_Document.pdf).
- **Setup guide after handover** (new owner, step by step): [docs/setup-guide/CIPP_Setup_Guide_After_Handover.md](docs/setup-guide/CIPP_Setup_Guide_After_Handover.md) (also as [PDF](docs/setup-guide/CIPP_Setup_Guide_After_Handover.pdf) and [Word](docs/setup-guide/CIPP_Setup_Guide_After_Handover.docx)).
- **Requirements closure and release evidence:** [docs/release/](docs/release/).

## Contents

1. [Technology and versions](#technology-and-versions)
2. [Repository layout](#repository-layout)
3. [Run it locally](#run-it-locally)
4. [Configuration](#configuration)
5. [Testing](#testing)
6. [Deploy to production](#deploy-to-production)
7. [Security and data handling](#security-and-data-handling)
8. [Ownership, license and handoff](#ownership-license-and-handoff)

## Technology and versions

| Part | Technology | Version (pinned in `package-lock.json`) |
| --- | --- | --- |
| Runtime | Node.js | 20.9 or newer (CI and `.nvmrc` use 22) |
| Framework | Next.js App Router, React | Next 16.4.6, React 19.2.8 |
| Language | TypeScript | 5.x, strict mode |
| Styling | Tailwind CSS | 4.x |
| Database and sign-in | Supabase (PostgreSQL 17, Supabase Auth), `@supabase/ssr` | supabase-js 2.x, ssr 0.12 |
| Email | nodemailer (SMTP) or Resend | nodemailer 10.6 |
| AI extraction (optional) | NVIDIA hosted models, Claude API as fallback | `@anthropic-ai/sdk` 0.133 |
| Hosting and scheduled jobs | Vercel, Vercel Cron (`vercel.json`) | |
| Tests | Node's built-in test runner through `tsx`; PostgreSQL for migration and RLS checks | tsx 4.x |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | |

Install exactly the locked versions with `npm ci`.

## Repository layout

```
src/
  app/                 Pages and route handlers (Next.js App Router)
    (app)/             Signed-in screens: dashboard, catalog, discover, plan,
                       deadlines, papers, participation, joint, outcomes,
                       metrics, reports, admin, account
    api/cron/          Daily jobs called by Vercel Cron (CRON_SECRET protected)
    api/calendar/      Calendar subscription feed (.ics) by secret token
    login, signup, pending, forbidden
  components/          Shared UI (shell, forms, tables, admin, catalog)
  lib/                 Business logic, each module with its *.test.ts beside it
    auth/              Roles, permissions, session checks, safe redirects
    intake/            Safe page fetcher, rule and AI extraction, review queue
    discovery/         Theme search and listing-site rules
    jobs/              Deadline alerts, escalations, director reports, site recheck
    email/, messaging/ Email (SMTP/Resend) and Teams/Slack webhook senders
    legacy-import/     Spreadsheet importer for the old CAC list
    admin/             System checks, audit log, editable lists
    supabase/          Browser, server and service-role clients; generated types
  proxy.ts             Refreshes the session and sends signed-out users to /login
supabase/migrations/   Versioned SQL schema, row level security, triggers, seed data
scripts/
  ci/                  Migration and row-level-security checks used by CI
  legacy-import.ts     Command-line legacy import
docs/                  Operations reference, legacy import guide, user manual,
                       handoff document, setup guide after handover,
                       requirements closure and release evidence
.env.example           Every setting, with no secrets
vercel.json            Cron schedule for the three daily jobs
```

## Run it locally

**You need:** Node.js 20.9+ (22 recommended), npm, and a Supabase project (the free plan is enough).

1. **Get the code and install dependencies**

   ```sh
   git clone https://github.com/nlabib/SWE-Capstone-Project.git
   cd SWE-Capstone-Project
   npm ci
   ```

2. **Create the database.** In a new Supabase project, apply every file in `supabase/migrations/` in filename order. Either:
   - with the Supabase CLI: `npx supabase link --project-ref <your-project-ref>` then `npx supabase db push`, or
   - in the Supabase dashboard's SQL Editor: open each file in order, paste it and run it.

   The migrations create every table, the row level security policies, the triggers and the seed lists (centers, themes, statuses, deadline types).

3. **Configure Supabase Auth.** Authentication > Providers > Email must be on. Under Authentication > URL Configuration, set the Site URL to `http://localhost:3000` for local work (your production URL once deployed).

4. **Set environment variables.** Copy the example file and fill in the two required values from Supabase > Project Settings > API:

   ```sh
   cp .env.example .env.local
   ```

   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are all you need to start. Everything else is optional; see [Configuration](#configuration).

5. **Start the app**

   ```sh
   npm run dev
   ```

   Open http://localhost:3000 and choose **Request an account**. The very first account ever created becomes the administrator and is active straight away; every later sign-up waits for an admin to approve it on **Admin > Users**.

6. **Check the setup.** Sign in as the admin and open **Admin > System checks** (`/admin/checks`). It lists every setting and migration as pass or fail, with the fix for each one, and has buttons to send a test email, test the AI extractor and send a test team-chat or text message.

To build and run the production bundle locally: `npm run build` then `npm start`.

## Configuration

All settings are environment variables. `.env.example` lists every one with an explanation and no real values. Features whose key is missing keep working and show "needs API key" or "not set up" instead of failing.

| Variable | Needed for | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Everything | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Daily jobs, adding users from Admin > Users, legacy import CLI. Server only | For jobs |
| `CRON_SECRET` | Authorizing Vercel Cron calls to `/api/cron/*` | For jobs |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Sending email through any mailbox (for example Gmail with an app password) | For email |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending email through Resend instead of SMTP | Optional |
| `NVIDIA_API_KEY` (or `ANTHROPIC_API_KEY`), `AI_EXTRACTION_MODEL` | AI-assisted extraction of conference details | Optional |
| `BRAVE_SEARCH_API_KEY` | Discover > Search by theme | Optional |
| `ALERTS_WEBHOOK_URL` | Posting alert digests to a Teams or Slack channel | Optional extra, out of scope |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, `SMS_TO` | Texting alert digests to the numbers in `SMS_TO` | Optional extra, out of scope |
| `APP_URL` | Links inside emails (defaults to the Vercel production URL) | Optional |

**In scope vs. optional extras.** Email (SMTP or Resend) is part of the agreed scope: director reports, deadline alert emails and escalations depend on it. Teams/Slack alerts and Twilio text messages are **outside the agreed scope** of this release. They are built, tested and work as soon as their settings are added, but the project does not depend on them and the sponsor has not committed to a provider. Without their settings they are skipped, never failed, and in-app and email alerts are unaffected.

Never commit `.env.local` (it is git-ignored) and never prefix a secret with `NEXT_PUBLIC_`.

## Testing

| Command | What it checks |
| --- | --- |
| `npm test` | Unit tests for the business logic: roles and redirects, intake fetching and extraction, AI value checking, duplicate detection, budgets and costs, metrics formulas, deadline alerts and escalations, report scheduling and CSVs, calendar files, legacy import, system checks |
| `npm run test:coverage` | The same tests with a line, branch and function coverage report |
| `npm run lint` | ESLint with the Next.js rules |
| `npm run typecheck` | Generates Next.js route types, then `tsc --noEmit` |
| `npm run build` | Production build |
| `npm run test:db` | Applies every migration to an empty PostgreSQL, checks the sign-up trigger, then runs row level security checks for a signed-out visitor, a pending account, a viewer and an admin. Needs `psql` and the usual `PGHOST`/`PGUSER`/`PGPASSWORD`/`PGDATABASE` variables pointing at a throwaway database |

The unit tests need no network, database or keys, so they run the same way on any machine. GitHub Actions runs all of the above on every pull request and on every push to `main` (jobs "Lint, typecheck, test, build" and "Database migrations"); both must pass before a pull request can merge.

## Deploy to production

The live system runs on Vercel (app and cron) and Supabase (database and auth).

1. **Supabase:** create the project and apply the migrations as in [Run it locally](#run-it-locally), step 2. Set Authentication > URL Configuration > Site URL to the production address.
2. **Vercel:** Add New > Project, import this GitHub repository. Vercel detects Next.js; keep the default build command (`next build`) and output.
3. **Environment variables:** in Vercel > Project Settings > Environment Variables, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` (any long random string, for example `openssl rand -hex 32`), plus whichever optional settings you want. Redeploy after changing them.
4. **Deploy:** every push to `main` deploys to production; other branches get preview deployments. The three daily jobs in `vercel.json` start automatically.
5. **Verify:** sign in as an admin and open Admin > System checks. Every line should pass except the optional features you chose not to set up.

To run a job by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/deadline-alerts` (also `director-reports` and `site-recheck`), or use the Run now buttons on Admin > Alerts and report emails.

**Schema changes:** never edit tables in the dashboard. Add a new file to `supabase/migrations/`, add it to `MIGRATIONS` in `src/lib/admin/checks.ts` and to `public.system_schema_status()` (a test enforces the list), apply it, then regenerate the types:

```sh
npx supabase gen types typescript --project-id <your-project-ref> > src/lib/supabase/database.types.ts
```

## Security and data handling

- **Secrets:** none are committed. `.env*` files are git-ignored except `.env.example`, which holds placeholders only. The service role key, cron secret, email and AI keys are read on the server only.
- **Sign-in and roles:** Supabase email and password sign-in. New accounts start inactive until an admin approves them. Seven roles (administrator, research office, finance, coordinator, supervisor, member and read-only viewer) are checked in the app (`requireUser`, `requirePermission`) and again in PostgreSQL row level security on every table, so the database refuses anything the screen would not offer. Users can't change their own role.
- **Audit trail:** changes to key records are written to `audit_log` (Admin > Change history).
- **Fetching outside pages:** the intake fetcher only reaches public http(s) sites on ports 80 and 443, refuses private and loopback addresses at connect time, re-checks every redirect and caps time and size.
- **AI:** values the AI suggests must quote the page they came from, are stored as unverified suggestions and are never saved without a reviewer's approval.
- **Input handling:** server actions validate form input; catalog search escapes filter syntax and LIKE wildcards; CSV exports neutralize spreadsheet formulas; sign-in redirects stay on this site.
- **Headers:** every response sends `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, a strict referrer policy and HSTS.
- **Personal data:** the app stores names, work emails, roles and centers of KSU staff and students, plus their travel plans and papers. Calendar subscription links contain a secret token that each person can reset or turn off.
- **Dependencies:** `npm audit` reports no known vulnerabilities at release.

## Ownership, license and handoff

Built in Fall 2026 for the KSU CCSE capstone course (instructor Yan Huang) for sponsor Robin Moss, CCSE, by Nasimul Labib, Gavin Johnson, Doutche Mpindu, Tyler Pellegrini and Isaiah Johnson. See [LICENSE](LICENSE) for the terms of use.

To hand the system over, the owners:

1. Transfer this GitHub repository (Settings > General > Transfer ownership) or add the new maintainers as collaborators.
2. Transfer the Vercel project and the Supabase project to the new owner's accounts, or add them as members, then rotate `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` and any email or AI keys.
3. Make the new maintainer an administrator on Admin > Users.

Alternatively, a new owner can stand up their own copy from scratch with [Run it locally](#run-it-locally) and [Deploy to production](#deploy-to-production). The [Setup Guide After Handover](docs/setup-guide/CIPP_Setup_Guide_After_Handover.md) walks through either path step by step, from getting the code to passing Admin > System checks and rotating keys.
