# CCSE Conference Intelligence & Planning Platform (CIPP)

**Setup Guide After Handover**

Step-by-step instructions for the new owner to stand up, configure, verify and secure their own CIPP deployment

| **Item**            | **Detail**                                                                                            |
|---------------------|-------------------------------------------------------------------------------------------------------|
| For                 | The new technical owner of CIPP (a future capstone team, KSU IT or the CCSE research office)          |
| Release             | CIPP v1.0.0, branch main of the GitHub repository (release ZIP: final-closure/CIPP_v1.0.0_source.zip) |
| Prepared by         | Nasimul Labib, Gavin Johnson, Doutche Mpindu, Tyler Pellegrini, Isaiah Johnson                        |
| Sponsor             | Robin Moss, CCSE, Kennesaw State University                                                           |
| Document version    | 1.0, 3 December 2026                                                                                  |
| Companion documents | Final Handoff Document (ownership, gaps, sign-off); repository README; User Manual                    |


## Before you start

### What you are setting up

CIPP is one Next.js web application. It needs three services, all of which have free plans that are enough for the current proof of concept:

| **Service**             | **What it does for CIPP**                                                | **Account needed**                   |
|-------------------------|--------------------------------------------------------------------------|--------------------------------------|
| GitHub                  | Holds the source code and runs the automated checks (CI) on every change | Yes                                  |
| Supabase                | PostgreSQL database and email/password sign-in                           | Yes                                  |
| Vercel                  | Hosts the website and runs the three daily scheduled jobs                | Yes                                  |
| Email (Gmail or Resend) | Sends deadline reminders, escalations and director reports               | Yes, for email (in scope)            |
| NVIDIA build.nvidia.com | Free AI models that help extract conference details                      | Optional                             |
| Brave Search API        | Discover \> Search by theme                                              | Optional                             |
| Teams or Slack webhook  | Posts alert digests to a channel                                         | Optional extra, outside agreed scope |
| Twilio                  | Texts alert digests to phones                                            | Optional extra, outside agreed scope |

### Choose your path

- **Path A: take over the running system.** The current owner transfers the GitHub repository, Supabase project and Vercel project to you. All data is kept. Do Step 1 (transfer part), Step 9 (first admin), Step 10 (verify) and Step 12 (rotate keys); skip the rest unless something is missing.

- **Path B: your own fresh copy.** You create new GitHub, Supabase and Vercel projects in your own accounts and start with an empty database. Follow every step in order. This guide is written mainly for Path B.

### What you need on your computer

| **Tool**                              | **Version**                                | **Check with**         |
|---------------------------------------|--------------------------------------------|------------------------|
| Git                                   | Any recent                                 | git --version          |
| Node.js                               | 20.9 or newer (22 recommended; CI uses 22) | node -v                |
| npm                                   | Comes with Node.js                         | npm -v                 |
| Supabase CLI (optional)               | Run through npx, nothing to install        | npx supabase --version |
| OpenSSL or Node (for a random secret) | Any                                        | openssl version        |

Allow about 1.5 to 2 hours for Path B the first time. Keep a private password manager open: you will collect several keys along the way, and none of them should ever be pasted into documents, chats or git.

### Key worksheet

Tick each value off as you collect it. Write the values themselves only into your password manager and Vercel, never here.

| **Value**                                            | **Where you get it**                     | **Step** | **Got it** |
|------------------------------------------------------|------------------------------------------|----------|------------|
| Supabase project URL                                 | Supabase \> Project Settings \> API      | 3        | ☐          |
| Supabase publishable (anon) key                      | Supabase \> Project Settings \> API Keys | 3        | ☐          |
| Supabase service role / secret key                   | Supabase \> Project Settings \> API Keys | 3        | ☐          |
| Supabase database password                           | Chosen when creating the project         | 3        | ☐          |
| CRON_SECRET                                          | Generated by you                         | 4        | ☐          |
| SMTP app password or Resend API key                  | Google account or resend.com             | 5        | ☐          |
| NVIDIA API key (optional)                            | build.nvidia.com                         | 6        | ☐          |
| Brave Search API key (optional)                      | api-dashboard.search.brave.com           | 6        | ☐          |
| Teams/Slack webhook URL (optional extra)             | Teams Workflows or Slack app             | 6        | ☐          |
| Twilio SID, auth token, from number (optional extra) | Twilio Console                           | 6        | ☐          |

## Step 1: Get the code into your GitHub

### 1.1 Option 1: the current owner transfers the repository (Path A)

1.  The current owner (GitHub nlabib) opens the repository \> **Settings \> General \> Danger Zone \> Transfer ownership**, and enters your GitHub user or organization name.

2.  You accept the transfer from the email GitHub sends. Old links redirect automatically.

3.  If Vercel was connected to the old location, reconnect it in Vercel \> Project \> Settings \> Git.

### 1.2 Option 2: copy it into a new private repository (Path B)

The repository is private, so instead of a public fork, make a full copy with its history. Ask the current owner to add you as a collaborator first (Settings \> Collaborators), or use the release ZIP.

1.  On GitHub, create a new **private** repository in your account or organization, with no README, license or .gitignore (it must be empty). Example name: CIPP.

2.  Copy every branch and tag into it:

> git clone --mirror https://github.com/nlabib/SWE-Capstone-Project.git
>
> cd SWE-Capstone-Project.git
>
> git push --mirror https://github.com/\<you\>/CIPP.git
>
> cd .. && rm -rf SWE-Capstone-Project.git

**No access to the original repository?** Unzip CIPP_v1.0.0_source.zip from the release package, then inside the folder run git init, git add ., git commit -m "CIPP v1.0.0", git branch -M main, git remote add origin https://github.com/\<you\>/CIPP.git and git push -u origin main. You lose the commit history but have the exact release.

### 1.3 Turn on the safety checks

1.  Repository \> **Actions**: if GitHub asks, enable workflows. The workflow file .github/workflows/ci.yml needs no secrets.

2.  Open any pull request (or push to main) once so the two checks appear: **Lint, typecheck, test, build** and **Database migrations**.

3.  **Settings \> Branches \> Add branch protection rule** (or Rulesets) for main: require a pull request before merging and require both status checks to pass.

## Step 2: Install and test on your computer

> git clone https://github.com/\<you\>/CIPP.git
>
> cd CIPP
>
> npm ci
>
> npm run lint
>
> npm run typecheck
>
> npm test
>
> npm run build

All four commands should finish without errors; npm test reports 160 passing tests at release. The tests need no database, network or keys. If npm run build complains about Supabase settings, set the two placeholder values CI uses: NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co and NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key.

This project uses **Next.js 16**, which differs from older Next.js tutorials (for example, middleware lives in src/proxy.ts). Read AGENTS.md before changing framework code.

## Step 3: Create the Supabase database

### 3.1 Create the project

1.  Sign in at supabase.com and choose **New project** in your organization.

2.  Name it (for example cipp), choose a strong **database password** and save it in your password manager, and pick a region near your users (the original uses US West).

3.  Wait a minute or two until the project is ready.

### 3.2 Collect the three API values

Open **Project Settings \> API** (and **API Keys**) and copy into your password manager:

- **Project URL**, for example https://abcdefgh.supabase.co. This becomes NEXT_PUBLIC_SUPABASE_URL.

- **Publishable key** (sb_publishable\_...) or the legacy **anon** key. This becomes NEXT_PUBLIC_SUPABASE_ANON_KEY. It is safe in the browser.

- **Secret key** (sb_secret\_...) or the legacy **service_role** key. This becomes SUPABASE_SERVICE_ROLE_KEY. It bypasses all access rules: keep it server-side only, never in git, never with a NEXT_PUBLIC\_ prefix.

### 3.3 Run the 15 migrations

The migrations in supabase/migrations/ build every table, access rule (row-level security), trigger and starter list. They must run **in filename order**, exactly once each. Choose one method:

**Method 1: Supabase CLI (recommended; records each migration)**

> npx supabase login
>
> npx supabase link --project-ref \<your-project-ref\>
>
> npx supabase db push

The project ref is the part of the project URL before .supabase.co. The CLI asks for the database password from 3.1.

**Method 2: SQL Editor in the dashboard.** Open **SQL Editor \> New query**, paste the whole of each file below in this order, and press **Run** for each. Wait for "Success" before the next one.

| **\#** | **File**                                               | **Adds**                                             |
|--------|--------------------------------------------------------|------------------------------------------------------|
| 1      | 20261004223443_identity_and_roles.sql                  | Accounts, roles, centers                             |
| 2      | 20261004223513_catalog_and_intake.sql                  | Catalog and intake                                   |
| 3      | 20261004223542_planning_deadlines_reports_outcomes.sql | Planning, deadlines, reports, outcomes               |
| 4      | 20261004223627_rls_and_triggers.sql                    | Access rules and triggers                            |
| 5      | 20261004223639_seed_reference_data.sql                 | Starter lists (CAC, CDSA, themes, statuses)          |
| 6      | 20261004223656_index_profiles_center.sql               | Index                                                |
| 7      | 20261004224500_review_fixes.sql                        | Review fixes                                         |
| 8      | 20261005170000_signup_approval.sql                     | Sign-up with admin approval                          |
| 9      | 20261005180000_alert_and_report_jobs.sql               | Alert and report jobs                                |
| 10     | 20261006170000_sponsor_roles.sql                       | Sponsor roles                                        |
| 11     | 20261006170100_sponsor_business_justification.sql      | Fees, funding, papers, participation, joint planning |
| 12     | 20261007120000_site_recheck_job.sql                    | Website recheck job                                  |
| 13     | 20261010120000_escalations_and_calendar_feeds.sql      | Escalations, calendar links                          |
| 14     | 20261011120000_bug_hunt_fixes.sql                      | Bug-hunt fixes                                       |
| 15     | 20261012120000_system_checks.sql                       | Helper used by Admin \> System checks                |

**Check it worked** (SQL Editor):

> select to_regclass('public.papers'), to_regclass('public.calendar_feeds');

Both columns must show a table name, not NULL. Admin \> System checks (Step 10) later confirms every migration individually.

### 3.4 Configure sign-in

1.  **Authentication \> Sign In / Providers \> Email**: make sure Email is enabled. Leave "Confirm email" on.

2.  **Authentication \> URL Configuration**: set **Site URL** to your production address once you have it from Step 7 (for example https://cipp-yourname.vercel.app). Add http://localhost:3000/\*\* under Redirect URLs for local work.

When SUPABASE_SERVICE_ROLE_KEY is set on the server, CIPP creates sign-ups already confirmed, so people do not need the Supabase confirmation email.

## Step 4: Make the scheduled-job password (CRON_SECRET)

Vercel sends this value with every scheduled job call; the job routes refuse any call without it. Generate a long random string with either command and save it:

> openssl rand -hex 32
>
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

Use a new value. Never reuse the team's old CRON_SECRET.

## Step 5: Set up email

Email is part of the agreed scope: deadline reminders, escalations and director reports are sent by email. Pick **one** option. If both are configured, SMTP is used.

### 5.1 Option A: Gmail (or any mailbox) over SMTP

1.  Use a dedicated mailbox if you can (for example a department Gmail account), not a personal one.

2.  Turn on **2-Step Verification** for the Google account (Google Account \> Security).

3.  Create an **app password**: Google Account \> Security \> App passwords (myaccount.google.com/apppasswords), name it CIPP, and copy the 16-character password.

4.  You will set: SMTP_HOST=smtp.gmail.com, SMTP_PORT=587, SMTP_USER=\<the address\>, SMTP_PASS=\<the app password\>. Leave SMTP_SECURE blank (587 uses STARTTLS; set it to true only for port 465).

5.  Optional: EMAIL_FROM=CCSE CIPP \<address\> to set the sender line.

Gmail allows about 500 emails a day. For a **KSU Office 365** mailbox use smtp.office365.com, port 587, but first ask KSU IT whether SMTP sign-in is allowed for that account; Microsoft is retiring password sign-in for SMTP.

### 5.2 Option B: Resend

1.  Create an account at resend.com and **add and verify a domain** you control (DNS records). Without a verified domain Resend only delivers to your own account email.

2.  API Keys \> Create API key with sending access.

3.  You will set: RESEND_API_KEY=\<key\> and EMAIL_FROM=CCSE CIPP \<cipp@your-domain\>.

Without any email settings the app still works: alerts appear in the app and emails are skipped, not failed. System checks then shows Email sending as not set up.

## Step 6: Optional keys

### 6.1 AI-assisted extraction: NVIDIA_API_KEY

1.  Sign in at build.nvidia.com (phone verification may be needed).

2.  Choose any model page \> **Get API Key**, generate a key (starts with nvapi-).

3.  You will set NVIDIA_API_KEY=\<key\>. The app tries Nemotron 3 Ultra, then Gemma 4, then Nemotron 3.5 Lightning. To use other models, set AI_EXTRACTION_MODEL to a comma-separated list.

Alternative: ANTHROPIC_API_KEY (Claude) is used only when no NVIDIA key is set. Without either, Discover shows "needs API key" and the rule-based extraction still works. AI values are always shown as unverified suggestions for a reviewer.

### 6.2 Theme search: BRAVE_SEARCH_API_KEY

1.  Sign up at api-dashboard.search.brave.com and choose a plan (a free plan is available).

2.  Create an API key and set BRAVE_SEARCH_API_KEY=\<key\>.

Without it, Discover \> Search by theme offers ready-made WikiCFP and Google searches instead.

### 6.3 Optional extras outside the agreed scope

The two features below are built and tested but are not part of the agreed release scope. Leave them blank unless the sponsor asks for them; nothing else depends on them.

**Teams or Slack channel digest: ALERTS_WEBHOOK_URL**

- **Microsoft Teams:** in the channel, choose **Workflows** \> "Post to a channel when a webhook request is received", finish the wizard and copy the https URL.

- **Slack:** create an app at api.slack.com/apps \> Incoming Webhooks \> On \> Add New Webhook to Workspace, pick the channel and copy the URL.

- Set ALERTS_WEBHOOK_URL=\<url\>. Treat the URL as a secret: anyone with it can post to the channel.

**Text messages: Twilio**

1.  Create a Twilio account at twilio.com and get a phone number that can send SMS (the trial number works for testing). On a trial account, texts only reach verified numbers. US numbers sending to US phones also need A2P 10DLC registration.

2.  From the Twilio Console copy the **Account SID** and **Auth Token**.

3.  Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (your Twilio number in +1... format) and SMS_TO (comma-separated recipient numbers in +country-code format).

All four Twilio values must be set for texts to send; with all blank, texts are skipped.

## Step 7: Deploy on Vercel

### 7.1 Import the project

1.  Sign in at vercel.com with your GitHub account (this links your Git author, see 7.4).

2.  **Add New \> Project**, choose your repository from Step 1 and press Import. If it is not listed, adjust the Vercel GitHub app's repository access.

3.  Framework preset: **Next.js** (detected). Leave the build command, output directory and install command at their defaults. Root directory: the repository root.

4.  Open **Environment Variables** on the same screen and add the values in 7.2 before pressing Deploy.

### 7.2 Environment variables

Add each for **Production** and **Preview** (Development is only needed if you use vercel env pull). Values are case-sensitive and must not have quotes or trailing spaces.

| **Variable**                                               | **Value**                                                  | **Needed**                          |
|------------------------------------------------------------|------------------------------------------------------------|-------------------------------------|
| NEXT_PUBLIC_SUPABASE_URL                                   | Supabase project URL (Step 3)                              | Required                            |
| NEXT_PUBLIC_SUPABASE_ANON_KEY                              | Supabase publishable / anon key                            | Required                            |
| SUPABASE_SERVICE_ROLE_KEY                                  | Supabase secret / service_role key                         | Required for jobs, Add user, import |
| CRON_SECRET                                                | The random string from Step 4                              | Required for jobs                   |
| APP_URL                                                    | Your production URL, e.g. https://cipp-yourname.vercel.app | Recommended                         |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS                 | From Step 5, Option A                                      | Email (in scope)                    |
| SMTP_SECURE                                                | Blank, or true for port 465                                | Optional                            |
| RESEND_API_KEY, EMAIL_FROM                                 | From Step 5, Option B (EMAIL_FROM also works with SMTP)    | Email alternative                   |
| NVIDIA_API_KEY                                             | From Step 6                                                | Optional                            |
| AI_EXTRACTION_MODEL                                        | Comma-separated model list                                 | Optional                            |
| ANTHROPIC_API_KEY                                          | Claude key, only if no NVIDIA key                          | Optional                            |
| BRAVE_SEARCH_API_KEY                                       | From Step 6                                                | Optional                            |
| ALERTS_WEBHOOK_URL                                         | Teams/Slack webhook URL                                    | Optional extra (out of scope)       |
| TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM, SMS_TO | From Twilio                                                | Optional extra (out of scope)       |

Never add a NEXT_PUBLIC\_ prefix to any secret: that would send it to every browser. .env.example in the repository lists the same names with explanations.

### 7.3 Deploy

1.  Press **Deploy** and wait for the build (about 2 minutes). Open the deployment URL: you should see the CIPP sign-in page.

2.  Note your production address (Project \> Domains). Put it in APP_URL and in Supabase **Site URL** (3.4) if you have not yet.

3.  **Any time you add or change an environment variable, redeploy**: Deployments \> latest \> ... \> Redeploy. Variables are only read at deploy time.

4.  From now on, every merge into main deploys production automatically; other branches get preview URLs.

### 7.4 Vercel Hobby plan: Git author rule

On the free Hobby plan, Vercel only deploys commits whose Git author is the Vercel account owner. If a deployment is blocked with "Git author ... must have access to the project on Vercel", link that GitHub login under Vercel **Account Settings \> Authentication**, or move the project to a Pro team (or a KSU-owned team) where collaborators can be added. Hobby is also limited to non-commercial use.

### 7.5 Optional: custom domain

Project \> Settings \> Domains \> Add, then follow the DNS instructions. Update APP_URL and the Supabase Site URL to the new domain and redeploy.

## Step 8: Confirm the scheduled jobs

vercel.json in the repository registers three daily jobs. Vercel picks them up on the first production deployment; there is nothing to create by hand.

| **Job**                         | **Route**                  | **Time (UTC)** |
|---------------------------------|----------------------------|----------------|
| Website recheck                 | /api/cron/site-recheck     | 11:00 daily    |
| Deadline alerts and escalations | /api/cron/deadline-alerts  | 12:00 daily    |
| Director report emails          | /api/cron/director-reports | 13:00 daily    |

1.  Vercel \> Project \> **Settings \> Cron Jobs**: the three jobs should be listed and enabled. On Hobby they run once a day within the scheduled hour.

2.  Vercel automatically sends Authorization: Bearer \<CRON_SECRET\>. If CRON_SECRET is missing, the routes refuse every call.

3.  Test one by hand from your computer (replace the host and secret):

> curl -H "Authorization: Bearer \<CRON_SECRET\>" https://\<your-host\>/api/cron/deadline-alerts

A JSON summary means it worked; 401 means the secret is wrong or not deployed yet. Easier: after Step 9, use **Admin \> Alerts and report emails \> Run now**.

## Step 9: Create the first administrator

**Important:** the very first account ever created in the database becomes the administrator automatically. Every later sign-up starts inactive and waits for approval. So the new owner must sign up first, before sharing the link with anyone.

1.  Open your production URL \> **Request an account** (/signup), and sign up with the owner's work email and a strong password.

2.  Sign in. You land on the dashboard with **Admin** in the sidebar.

3.  Invite the team: they request an account; you approve each one on **Admin \> Users**, choosing their role (administrator, research office, finance, coordinator, supervisor, member or viewer) and center.

4.  **Path A (taken over):** sign in with the existing admin, approve your own account as admin, then deactivate the old team's accounts on Admin \> Users.

If the first sign-up was made by someone else by mistake, have that person give you the admin role on Admin \> Users and then deactivate their account.

## Step 10: Verify with Admin \> System checks

Open **Admin \> System checks** (/admin/checks). It tests every setting, every migration and every scheduled job, and shows the fix for anything that is not passing.

1.  First go to **Admin \> Alerts and report emails** and press **Run now** for each of the three jobs, so their checks have a run to judge (a new deployment otherwise shows "not run yet" until the next day).

2.  Return to System checks and reload.

3.  Press **Send test email** and confirm it arrives. Press **Test AI** if you set an AI key. Use the test buttons for team chat and text messages only if you set those extras.

### 10.1 What "done" looks like

| **Result**                                                          | **Meaning**                                                                                        |
|---------------------------------------------------------------------|----------------------------------------------------------------------------------------------------|
| **29 pass**, 2 "not set up" (Team chat alerts, Text message alerts) | Complete. This is the expected result for the agreed scope, and matches the live system at release |
| 31 pass                                                             | Complete, with both optional extras also configured                                                |
| Email sending: not set up                                           | Step 5 not done, or SMTP only half filled in                                                       |
| Theme search or AI: not set up                                      | Optional key missing (Step 6); everything else still works                                         |
| A migration fails                                                   | That file was not run or failed part-way. Run it in the SQL Editor (Step 3), then reload           |
| Service role key or Scheduled job password fails                    | Missing or wrong value in Vercel, or you did not redeploy after adding it                          |
| A job fails                                                         | The check names the error, usually a missing key above. Fix it and press Run now                   |

## Step 11: Lists and data

- **Admin \> Lists:** check the centers (CAC, CDSA), themes, planning statuses and deadline types created by the starter migration.

- **Admin \> Criteria & alerts:** enter the selection criteria weights once the sponsor decides them, and review the reminder windows (default 90/60/30/14/7 days) and the 3-day escalation.

- **Legacy spreadsheet:** Admin \> Import legacy list. Always run the dry run first, then Import. See docs/legacy-import.md.

- **Copying data from the old system (Path B):** every profile row points at a sign-in account (auth.users), so copy the accounts together with the app data, not public alone. After running the migrations in the new project, run npx supabase db dump --db-url \<old-connection-string\> --data-only -f data.sql (this includes the auth schema, so user IDs, passwords and roles are kept), then psql --single-transaction --variable ON_ERROR_STOP=1 --command "SET session_replication_role = replica" --file data.sql --dbname \<new-connection-string\>. The replica setting stops the sign-up trigger from creating duplicate profiles during the restore. Connection strings are under Project Settings \> Database. If you only need the conference data and not the old accounts, start empty instead and re-enter or import it.

- **Smoke test:** add a conference and an edition, check a conference by its website on Discover and approve it in the review queue, create a planning record, subscribe to the deadlines calendar, and download the Metrics CSV.

## Step 12: Rotate the team's keys

During development, the student team created and handled several keys. After handover, every one of them must be replaced and the old ones revoked, so former team members have no remaining access. This step is **required on Path A** and good practice on Path B (revoke anything the team still holds).

| **Secret**                              | **How to replace it**                                                                                                             | **Then**                     |
|-----------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------|------------------------------|
| SUPABASE_SERVICE_ROLE_KEY               | Supabase \> Project Settings \> API Keys: create a new secret key (or roll the JWT secret for legacy keys) and delete the old one | Update in Vercel             |
| Supabase database password              | Supabase \> Project Settings \> Database \> Reset database password                                                               | Update your password manager |
| NEXT_PUBLIC_SUPABASE_ANON_KEY           | Only changes if you rotate legacy JWT keys; publishable keys can be re-created                                                    | Update in Vercel if changed  |
| CRON_SECRET                             | Generate a new value (Step 4)                                                                                                     | Update in Vercel             |
| NVIDIA_API_KEY                          | **Must be replaced:** the team's key was exposed in a chat. The team member revokes it at build.nvidia.com; you create your own   | Update in Vercel             |
| SMTP app password / RESEND_API_KEY      | Create your own; the old account owner deletes theirs                                                                             | Update in Vercel             |
| BRAVE_SEARCH_API_KEY, ANTHROPIC_API_KEY | Create your own if used                                                                                                           | Update in Vercel             |
| ALERTS_WEBHOOK_URL, Twilio token        | Create a new webhook / rotate the auth token if they were ever set                                                                | Update in Vercel             |

**Then:**

1.  Redeploy in Vercel so the new values take effect.

2.  Re-run Admin \> System checks: you should again see 29 pass.

3.  Remove former team members from the GitHub repository, Supabase organization, Vercel team, Jira and Confluence.

4.  Deactivate their accounts in the app on Admin \> Users, and keep at least two active administrators.

5.  Delete any local .env.local copies on team laptops (ask the team to confirm).

## After setup: keeping it healthy

- **Weekly:** approve sign-ups, work the review queue, glance at System checks and Alerts and report emails for failed runs.

- **Code changes:** always through a pull request into main; both CI checks must pass. Merging deploys automatically. Roll back by promoting the previous deployment in Vercel.

- **Database changes:** add a new migration file, list it in MIGRATIONS in src/lib/admin/checks.ts and in public.system_schema_status(), apply it, and regenerate the types (npx supabase gen types typescript --project-id \<ref\> \> src/lib/supabase/database.types.ts). Never edit tables only in the dashboard.

- **Free-plan limits:** Supabase free projects pause after a week without activity (restore from the dashboard); Vercel Hobby is non-commercial. For long-term departmental use, move both to KSU-owned plans.

- **Backups:** export data each term with pg_dump or the dashboard.

- **More detail:** repository README and docs/operations.md; the Final Handoff Document; the Confluence space CIPP.

### Troubleshooting

| **Symptom**                                  | **Fix**                                                                                                   |
|----------------------------------------------|-----------------------------------------------------------------------------------------------------------|
| Blank page or "Supabase" error on every page | Check the two NEXT_PUBLIC_SUPABASE\_ values in Vercel, redeploy; check the Supabase project is not paused |
| Sign-up email link goes to localhost         | Supabase Site URL still set to localhost (3.4)                                                            |
| New user sees nothing after signing in       | Account is waiting for approval; approve on Admin \> Users                                                |
| "Add a user" form missing on Admin \> Users  | SUPABASE_SERVICE_ROLE_KEY not set                                                                         |
| Jobs return 401                              | CRON_SECRET missing or not redeployed                                                                     |
| Test email fails with Gmail                  | Use an app password, not the account password; 2-Step Verification must be on                             |
| AI test fails with 410 or 404                | The NVIDIA model was retired; set AI_EXTRACTION_MODEL to a current model                                  |
| Deployment blocked by Git author             | See 7.4                                                                                                   |

## Appendix. Setup checklist

- Code in your GitHub; CI enabled; main protected with both checks

- npm ci, npm test, npm run build pass on your computer

- Supabase project created; 15 migrations applied; Site URL set

- CRON_SECRET generated

- Email configured (Gmail SMTP or Resend) and test email received

- Optional keys added as wanted (NVIDIA, Brave; extras only if requested)

- Vercel project deployed with all environment variables; redeployed after changes

- Three cron jobs visible in Vercel; each Run now once

- First admin account created by the new owner; team approved

- Admin \> System checks shows 29 pass (2 optional extras not set up)

- All team keys rotated; former members removed and deactivated

- Sponsor told who the new technical contact is
