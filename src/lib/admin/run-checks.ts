import "server-only";
import { JOB_LABELS, jobSettings, type JobName } from "@/lib/jobs/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkSupabase } from "@/lib/supabase/health";
import { createClient } from "@/lib/supabase/server";
import {
  envChecks,
  isMissingError,
  jobCheck,
  migrationChecks,
  MIGRATIONS,
  vercelSteps,
  type Check,
  type CheckGroup,
  type JobRunRow,
} from "./checks";

// The live part of Admin > System checks. Every check catches its own
// errors, so one broken piece shows as a failed line, never a crashed page.

/** Tables the main pages read, checked through the admin's own session. */
const KEY_TABLES = [
  ["profiles", "People"],
  ["centers", "Centers"],
  ["themes", "Themes"],
  ["conferences", "Conferences"],
  ["conference_editions", "Editions"],
  ["deadlines", "Deadlines"],
  ["planning_records", "Plans"],
  ["participation_requests", "Participation requests"],
  ["papers", "Papers"],
  ["outcome_reports", "Outcome reports"],
  ["intake_submissions", "Discover submissions"],
  ["report_subscriptions", "Director reports"],
] as const;

type Client = Awaited<ReturnType<typeof createClient>>;

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function databaseGroup(db: Client): Promise<CheckGroup> {
  const checks: Check[] = [];
  const health = await checkSupabase();
  checks.push({
    id: "db-reachable",
    title: "Database reachable",
    status: health.ok ? "pass" : "fail",
    detail: health.detail,
    fix: health.ok
      ? undefined
      : [
          "In Supabase, check the capstoneproject project isn't paused (free projects pause after a week without use). Press Restore if it is.",
          "Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY under Environment variables below.",
        ],
  });

  const counts = await Promise.all(
    KEY_TABLES.map(async ([table, label]) => {
      try {
        const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
        return { label, count: error ? null : (count ?? 0), error: error?.message ?? null };
      } catch (err) {
        return { label, count: null, error: message(err) };
      }
    }),
  );
  const broken = counts.filter((c) => c.error);
  checks.push({
    id: "db-tables",
    title: "Key tables readable",
    status: broken.length === 0 ? "pass" : "fail",
    detail:
      broken.length === 0
        ? counts.map((c) => `${c.label} ${c.count}`).join(" · ")
        : `Couldn't read ${broken.map((c) => `${c.label} (${c.error})`).join("; ")}.`,
    fix:
      broken.length === 0
        ? undefined
        : ["Usually a database update is missing: see Database updates below and paste the missing ones.", "Reload this page."],
  });

  const admin = createAdminClient();
  if (!admin) {
    checks.push({
      id: "db-service-role",
      title: "Service role key accepted",
      status: "warn",
      detail: "SUPABASE_SERVICE_ROLE_KEY isn't set, so adding users and the scheduled jobs can't work.",
      fix: vercelSteps("SUPABASE_SERVICE_ROLE_KEY"),
    });
  } else {
    try {
      // Listing auth users needs the service role itself; a publishable key
      // pasted here by mistake would still read tables, filtered by RLS.
      const { error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
      checks.push({
        id: "db-service-role",
        title: "Service role key accepted",
        status: error ? "fail" : "pass",
        detail: error
          ? `The database refused SUPABASE_SERVICE_ROLE_KEY: ${error.message}.`
          : "The database accepts SUPABASE_SERVICE_ROLE_KEY.",
        fix: error
          ? [
              "Copy the secret (service_role) key again from Supabase > Project Settings > API Keys. It may have been rotated, pasted with a space, or be the publishable key by mistake.",
              ...vercelSteps("SUPABASE_SERVICE_ROLE_KEY").slice(1),
            ]
          : undefined,
      });
    } catch (err) {
      checks.push({ id: "db-service-role", title: "Service role key accepted", status: "fail", detail: message(err) });
    }
  }

  return { id: "database", title: "Database", description: "Supabase is reachable and the main tables can be read.", checks };
}

async function migrationsGroup(db: Client): Promise<CheckGroup> {
  const description = "Which database updates (supabase/migrations) are live, checked by looking at the schema itself.";
  try {
    const { data, error } = await db.rpc("system_schema_status");
    if (!error && data && typeof data === "object" && !Array.isArray(data)) {
      return { id: "migrations", title: "Database updates", description, checks: migrationChecks(data as Record<string, boolean>, true) };
    }
    if (error && !isMissingError(error)) throw new Error(error.message);
  } catch (err) {
    return {
      id: "migrations",
      title: "Database updates",
      description,
      checks: [{ id: "mig-error", title: "Couldn't check database updates", status: "fail", detail: message(err) }],
    };
  }

  // The helper isn't installed yet: probe what the normal API can see.
  const live: Record<string, boolean | null> = {};
  await Promise.all(
    MIGRATIONS.map(async (m) => {
      if (!m.probe) return;
      const [table, column] = m.probe.split(".");
      try {
        const { error } = await db
          .from(table as "profiles")
          .select(column ?? "*", { head: true, count: "exact" })
          .limit(1);
        live[m.version] = error ? (isMissingError(error) ? false : null) : true;
      } catch {
        live[m.version] = null;
      }
    }),
  );
  return { id: "migrations", title: "Database updates", description, checks: migrationChecks(live, false) };
}

async function jobsGroup(db: Client, now: Date): Promise<CheckGroup> {
  const ready = jobSettings();
  const jobs = Object.keys(JOB_LABELS) as JobName[];
  let runs: JobRunRow[] = [];
  let readError: string | null = null;
  try {
    const { data, error } = await db
      .from("job_runs")
      .select("job, status, trigger, error, started_at, finished_at")
      .order("started_at", { ascending: false })
      .limit(60);
    if (error) readError = error.message;
    runs = data ?? [];
  } catch (err) {
    readError = message(err);
  }
  const checks: Check[] = readError
    ? [{ id: "job-read", title: "Job history", status: "fail", detail: `Couldn't read job_runs: ${readError}.` }]
    : jobs.map((job) => jobCheck(job, JOB_LABELS[job], runs.find((r) => r.job === job), ready, now));
  return {
    id: "jobs",
    title: "Scheduled jobs",
    description: "Vercel Cron starts these every day. Each line judges the newest run.",
    checks,
  };
}

async function integrationsGroup(db: Client): Promise<CheckGroup> {
  let check: Check;
  try {
    // A made-up token: a working feed answers "no such link" (null).
    const { data, error } = await db.rpc("calendar_feed", { feed_token: "system-check-".padEnd(40, "0") });
    check = error
      ? {
          id: "calendar-feed",
          title: "Calendar subscription feed",
          status: "fail",
          detail: isMissingError(error)
            ? "The calendar feed function isn't in the database, so subscription links on Deadlines don't work."
            : `The calendar feed failed: ${error.message}.`,
          fix: ["Paste 20261010120000_escalations_and_calendar_feeds.sql, then 20261011120000_bug_hunt_fixes.sql (see Database updates)."],
        }
      : {
          id: "calendar-feed",
          title: "Calendar subscription feed",
          status: data == null ? "pass" : "warn",
          detail:
            data == null
              ? "The feed answers and turns away unknown links. Make your own link on Deadlines to try it in a calendar app."
              : "The feed answered a made-up link with data. It should refuse unknown links.",
        };
  } catch (err) {
    check = { id: "calendar-feed", title: "Calendar subscription feed", status: "fail", detail: message(err) };
  }
  return {
    id: "integrations",
    title: "Email, AI and team chat",
    description: "Whether each outside service is set up. Use the buttons to send a real test.",
    checks: [check],
  };
}

export async function runSystemChecks(now = new Date()): Promise<CheckGroup[]> {
  const db = await createClient();
  const [database, migrations, jobs, integrations] = await Promise.all([
    databaseGroup(db),
    migrationsGroup(db),
    jobsGroup(db, now),
    integrationsGroup(db),
  ]);
  const env = envChecks();
  const integrationIds = new Set(["env-email", "env-ai", "env-chat", "env-sms", "env-search"]);
  integrations.checks.unshift(...env.filter((c) => integrationIds.has(c.id)));
  return [
    database,
    migrations,
    {
      id: "env",
      title: "Environment variables",
      description: "Settings in Vercel. Only whether each is set is shown, never the value.",
      checks: env.filter((c) => !integrationIds.has(c.id)),
    },
    jobs,
    integrations,
  ];
}
