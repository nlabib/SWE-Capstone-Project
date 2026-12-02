import { timingSafeEqual } from "node:crypto";
import { emailFrom, emailProvider } from "@/lib/email/sender";
import { getSmsSender } from "@/lib/messaging/sms";
import type { Json } from "@/lib/supabase/database.types";
import type { Db } from "./alerts";

export type JobName = "deadline_alerts" | "director_reports" | "site_recheck";

export const JOB_LABELS: Record<JobName, string> = {
  deadline_alerts: "Deadline alerts and new-conference notices",
  director_reports: "Director report emails",
  site_recheck: "Recheck conference websites",
};

/** What the scheduled jobs need, for the Admin status card. Never exposes values. */
export function jobSettings(env: Record<string, string | undefined> = process.env) {
  return {
    cronSecret: !!env.CRON_SECRET?.trim(),
    serviceKey: !!env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    email: !!emailProvider(env),
    emailProvider: emailProvider(env),
    emailFrom: emailProvider(env) ? emailFrom(env) : null,
    chat: !!env.ALERTS_WEBHOOK_URL?.trim(),
    sms: getSmsSender(env).configured,
  };
}

/**
 * Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Without a secret
 * configured nothing is allowed, so the routes are never open.
 */
export function isAuthorizedCron(authorization: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret?.trim() || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret.trim()}`);
  const given = Buffer.from(authorization);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Runs a job and records it in job_runs (running, then ok/failed). */
export async function recordRun<T extends object>(
  db: Db,
  job: JobName,
  trigger: "cron" | "manual",
  run: () => Promise<T>,
): Promise<T> {
  const { data: row } = await db.from("job_runs").insert({ job, trigger }).select("id").single();
  try {
    const summary = await run();
    if (row) {
      await db
        .from("job_runs")
        .update({ status: "ok", summary: summary as Json, finished_at: new Date().toISOString() })
        .eq("id", row.id);
    }
    return summary;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (row) {
      await db.from("job_runs").update({ status: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", row.id);
    }
    throw err;
  }
}
