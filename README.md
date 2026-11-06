# CCSE CIPP

CCSE Conference Intelligence & Planning Platform (capstone). Next.js (App Router, TypeScript) hosted on Vercel, with Supabase for the database and auth.

## Local development

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL and anon (publishable) key from the Supabase dashboard (Project Settings > API).
3. `npm run dev` and open http://localhost:3000. You'll be sent to `/login`; sign in to reach the home page, which shows whether Supabase is connected.
4. `npm test` runs the unit tests.

## Supabase clients

- `src/lib/supabase/client.ts`: for Client Components (browser).
- `src/lib/supabase/server.ts`: for Server Components, Server Actions and Route Handlers.
- `src/proxy.ts`: refreshes the auth session cookie on each request and sends signed-out users to `/login`.
- `src/lib/supabase/database.types.ts`: generated TypeScript types for the schema. Both clients are typed with it, so `supabase.from("conferences")` autocompletes columns.

## Sign-in and roles

Users sign in with email and password (Supabase Auth). Anyone can request an account at `/signup`; it starts inactive and pending, the person sees a "waiting for approval" page, and an admin approves (choosing a role and center) or rejects it on **Admin > Users**. Only the very first account ever created becomes admin automatically (migration `20261005170000_signup_approval.sql`). Admins can also add people directly with a temporary password, and everyone can change their own password from the link under their name in the top bar. Adding users needs `SUPABASE_SERVICE_ROLE_KEY` set on the server (Vercel: Project Settings > Environment Variables); without it, add accounts in Supabase under Authentication > Users and set their role on Admin > Users. Never expose that key to the browser.

Admins edit themes, planning statuses and deadline types on **Admin > Lists**. Items are retired rather than deleted, because existing records still refer to them.

**Admin > Criteria & alerts** edits the selection criteria (weights stay blank until the sponsor sets them) and the alert reminder windows the daily job reads. **Admin > Change history** shows the `audit_log`: who added, changed or removed key records and when, filterable by record type or a single record (a conference page's History button opens its own). Adding or renaming a conference warns when the name, acronym or website matches one already in the catalog; ticking "This is a different conference" saves anyway.

Roles come from the SDS (FR-24) and are stored in `public.profiles.role`:

- `admin`: Program Coordinator / Administrator, full access.
- `contributor`: Faculty / Conference Contributor, can recommend conferences and submit outcomes and follow-ups.
- `viewer`: read-only. Also used when a user has no profile row.

If an admin sets `profiles.is_active` to false, that user can still sign in, but `requireUser()` sends them to a "deactivated" notice and the database grants them no data.

In code, use `requireUser()`, `requireRole("admin")` or `requirePermission("catalog:edit")` from `src/lib/auth/session.ts` at the top of a page, layout or server action. `can(role, permission)` in `src/lib/auth/roles.ts` is for showing or hiding UI. `<SignOutButton />` lives in `src/components/auth`.

## Database

The schema lives in `supabase/migrations` as versioned SQL files (SDS section 5). Never change tables only in the Supabase dashboard; add a new migration instead, apply it, then regenerate the types:

```sh
npx supabase gen types typescript --project-id nlzkavevdrzqczkexdjd > src/lib/supabase/database.types.ts
```

Main tables: `conferences` (stable identity) and `conference_editions` (one per year, never overwritten), `themes`, `centers`, `conference_center_interests`, `source_evidence`, `intake_submissions` and `extraction_suggestions` (review queue), `evaluation_criteria`, `edition_evaluations`, `planning_records`, `deadlines`, `alert_configurations`, `alert_events`, `report_subscriptions`, `email_deliveries`, `job_runs`, `outcome_reports`, `follow_up_actions`, `profiles` and `audit_log`.

Row level security enforces the roles above: anon sees nothing; every role reads the catalog, plans, deadlines and outcomes; admins write everything; contributors can submit intake requests and source URLs and write their own outcome reports and follow-ups; report subscriptions and the audit log are admin-only.

A profile row is created automatically when an account is added. The first account becomes `admin`; later accounts start as `viewer` until an admin changes their role. Only admins can change a role.

## Conference intake and review

Discover > "Check a conference by its website" reads the official page on the server (`src/lib/intake`). The fetcher only reaches public http(s) sites on ports 80/443: it refuses private, loopback and link-local addresses at connect time (so DNS rebinding can't get round it), follows at most 3 redirects and re-checks each one, gives up after 8 seconds and reads at most 2 MB.

Extraction is deterministic: JSON-LD `Event` data first, then OpenGraph/meta tags and the page title, then dates and labelled deadlines in the page text. Nothing is guessed; a field the page doesn't state is left out. Each value is stored as a pending `extraction_suggestions` row with its confidence, next to a `source_evidence` row for the page.

Discover > "Search by theme" (SCRUM-39) runs one web search built from a theme, topic words, year, place and industry, and lists at most 10 results. It never crawls: results already in the catalog or the queue are flagged, and "Send to review" queues a result as a `theme_search` submission (with the criteria in `search_criteria`) that goes through the same URL check. The search runs through `src/lib/discovery/search.ts` (Brave Search by default, `BRAVE_SEARCH_API_KEY`); without a key the card says "needs API key" and offers the same search on WikiCFP and Google.

AI-assisted extraction (SCRUM-38) is optional. When a reviewer pulls a page, the rules in `src/lib/intake/extract.ts` run first; the fields they miss (except the year) go to an AI extractor (`src/lib/intake/ai.ts`: NVIDIA's free hosted models via `NVIDIA_API_KEY`, trying `nvidia/nemotron-3-ultra-550b-a55b`, then `google/gemma-4-31b-it`, then `nvidia/nemotron-3.5-lightning-30b-a3b` when one is busy, retired or unavailable; or Claude via `ANTHROPIC_API_KEY` when no NVIDIA key is set, model `claude-opus-5-5`; `AI_EXTRACTION_MODEL` overrides either, as a comma-separated list on NVIDIA). The AI only extracts and summarizes from that one page: each value must quote a passage that is actually on the page, or it is dropped. Which catalog conference and edition the page belongs to is always decided by the rules, never by an AI value. What's left is stored with method `ai` at 30% confidence, shown with an "AI suggestion" badge and left unticked, so a reviewer approves every value. The daily site recheck uses rules only. Another provider can be added by implementing `AiExtractor`. Without a key the step is skipped and Discover shows "Needs API key".

Reviewers (admin, research office, coordinator) approve on `/discover/review/<id>`. Blank catalog fields start ticked; values that would replace a recorded one start unticked and are labelled. If the record changed after the page was checked, approval refuses to write and asks for a fresh check, so verified values are never silently overwritten. Approval creates or updates the right edition (other years are never touched), saves accepted deadlines as verified, and marks the source verified with who and when. Contributors' submissions wait in the queue until a reviewer pulls the page.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`, with two jobs:

- **Lint, typecheck, test, build**: `npm run lint`, `npm run typecheck` (`next typegen` then `tsc`), `npm test` and `npm run build`. The build uses placeholder Supabase values, so CI needs no secrets.
- **Database migrations**: applies every file in `supabase/migrations` to an empty Postgres (with small stand-ins for Supabase's `auth` schema and API roles from `scripts/ci/supabase-stubs.sql`), then inserts two users to check the profile trigger. Run it locally against any Postgres with `PGHOST=... PGUSER=... scripts/ci/check-migrations.sh`.

`main` is protected: changes go in through a pull request, and both jobs must pass before merging.

## Deployment

Pushes to `main` deploy to production on Vercel; other branches get preview deployments. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Vercel project's environment variables. Never commit `.env.local` or the Supabase service role key. The project is on Vercel's Hobby plan, which only deploys commits authored by the account owner: commit under the owner's GitHub identity, or the deployment is blocked ("Hobby teams do not support collaboration") and has to be redeployed from the Vercel dashboard.

## Scheduled jobs: deadline alerts, director reports and site rechecks

Three Vercel Cron jobs (see `vercel.json`) call protected route handlers once a day:

- `/api/cron/deadline-alerts` (12:00 UTC) raises in-app alerts when a deadline enters a reminder window from `alert_configurations` (default 90/60/30/14/7 days) and when a new conference is added for a center. Each alert fires once (`alert_events.dedupe_key`). The deadline owner and admins get a digest email; new-conference notices go to members of the interested centers. Escalation rules (`kind = 'escalation'`, default 3 days) tell the supervisors of the people going and their center coordinators when a deadline is that close and nobody has marked it done on the Deadlines page (SCRUM-90). Done deadlines get no more reminders. When `ALERTS_WEBHOOK_URL` is set, each run's new alerts are also posted to one Teams or Slack channel.
- `/api/cron/site-recheck` (11:00 UTC) rechecks up to 12 official conference websites not checked in 30 days, through the same intake pipeline as Discover. New details become a pending submission in the review queue; a site that matches the catalog or can't be loaded is closed with a note. Conference pages show when the site was last checked. No email.
- `/api/cron/director-reports` (13:00 UTC) sends every `report_subscriptions` row that is due, with the CSV attached, then schedules the next one from its frequency (weekly by default; the cadence is still a sponsor decision). Each report opens with headline sponsor metrics for its center and the current year (papers accepted, expenditure, cost per accepted paper, participation, joint activity), and attaches a metrics CSV when CSVs are on.

Code is in `src/lib/jobs`; email goes through `src/lib/email/sender.ts` (SMTP through your own mailbox, or Resend). Set these in Vercel (see `.env.example`):

- `CRON_SECRET`: Vercel Cron sends it as a bearer token. Without it the routes refuse every request.
- `SUPABASE_SERVICE_ROLE_KEY`: the jobs read and write past RLS. Server-only.
- Email, either way (SMTP wins if both are set). Without either, alerts still appear in the app and every email is skipped, not failed; Admin shows "not set up".
  - Your own mailbox, no extra service: `SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_USER`, `SMTP_PASS`. Gmail is `smtp.gmail.com` port 587 with an [app password](https://myaccount.google.com/apppasswords) (needs 2-step verification), up to about 500 emails a day. A KSU Outlook / Office 365 mailbox uses `smtp.office365.com` port 587, but Microsoft has been retiring password sign-in for SMTP, so check with KSU IT that the account allows it. Any other mail server that accepts SMTP sign-in works the same way. Mail is sent from `SMTP_USER` unless `EMAIL_FROM` says otherwise.
  - Or Resend: `RESEND_API_KEY` and `EMAIL_FROM`.
- `ALERTS_WEBHOOK_URL` (optional): an https Teams Workflows or Slack incoming-webhook URL for the team-chat digest (`src/lib/messaging/chat.ts`). Text messages wait on the sponsor's choice of provider.

## Calendar subscriptions

Deadlines > "Subscribe instead" gives each person one secret link per scope (`/api/calendar/<token>?scope=mine|all|<center>`) that Outlook, Google or Apple Calendar can poll (SCRUM-91). Calendar apps send no session, so the route calls `public.calendar_feed(token)`, a security-definer function that returns the same events as the signed-in download, only for an active account's token. "Reset link" replaces the token; "Turn off" deletes it.

Admin > "Alerts and report emails" previews what the next run would raise and send (read-only), shows recent runs and emails, and has Run now / Send now buttons.

To trigger a job by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/deadline-alerts`.
