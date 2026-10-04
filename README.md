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

Users sign in with email and password (Supabase Auth). There is no self sign-up: create accounts in Supabase under Authentication > Users > Add user.

Roles come from the SDS (FR-24) and are stored in `public.profiles.role`:

- `admin`: Program Coordinator / Administrator, full access.
- `contributor`: Faculty / Conference Contributor, can recommend conferences and submit outcomes and follow-ups.
- `viewer`: read-only. Also used when a user has no profile row.

If an admin sets `profiles.is_active` to false, that user can still sign in, but `requireUser()` sends them to a "deactivated" notice and the database grants them no data.

To make someone an admin: `update public.profiles set role = 'admin' where email = 'them@kennesaw.edu';`

In code, use `requireUser()`, `requireRole("admin")` or `requirePermission("catalog:edit")` from `src/lib/auth/session.ts` at the top of a page, layout or server action. `can(role, permission)` in `src/lib/auth/roles.ts` is for showing or hiding UI. `<SignOutButton />` lives in `src/components/auth`.


## Database

The schema lives in `supabase/migrations` as versioned SQL files (SDS section 5). Never change tables only in the Supabase dashboard; add a new migration instead, apply it, then regenerate the types:

```sh
npx supabase gen types typescript --project-id nlzkavevdrzqczkexdjd > src/lib/supabase/database.types.ts
```

Main tables: `conferences` (stable identity) and `conference_editions` (one per year, never overwritten), `themes`, `centers`, `conference_center_interests`, `source_evidence`, `intake_submissions` and `extraction_suggestions` (review queue), `evaluation_criteria`, `edition_evaluations`, `planning_records`, `deadlines`, `alert_configurations`, `report_subscriptions`, `outcome_reports`, `follow_up_actions`, `profiles` and `audit_log`.

Roles live in `profiles.role`, and row level security enforces them:

| Role | Can do |
| --- | --- |
| `admin` (Program Coordinator) | Read and write everything, review the intake queue, manage users and report subscriptions. |
| `contributor` (Faculty) | Read everything; submit URLs and recommendations; write their own outcome reports and follow-ups. |
| `viewer` (read-only) | Read the catalog, plans, deadlines and outcomes. |

A profile is created automatically on sign-up. The first account becomes `admin`; later accounts start as `viewer` until an admin changes their role.

## Deployment

Pushes to `main` deploy to production on Vercel; other branches get preview deployments. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Vercel project's environment variables. Never commit `.env.local` or the Supabase service role key.
