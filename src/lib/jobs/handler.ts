import "server-only";
import { getEmailSender } from "@/lib/email/sender";
import { getChatSender } from "@/lib/messaging/chat";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAlerts } from "./alerts";
import { runSiteRecheck } from "./recheck";
import { runReports } from "./reports";
import { isAuthorizedCron, recordRun, type JobName } from "./run";

/** Runs one job with the service role and logs it. Shared by cron and "Run now". */
export async function runJob(job: JobName, trigger: "cron" | "manual") {
  const db = createAdminClient();
  if (!db) throw new MissingServiceKeyError();
  if (job === "site_recheck") return recordRun(db, job, trigger, () => runSiteRecheck(db));
  const sender = getEmailSender();
  return job === "deadline_alerts"
    ? recordRun(db, job, trigger, () => runAlerts(db, sender, new Date(), getChatSender()))
    : recordRun(db, job, trigger, () => runReports(db, sender));
}

export class MissingServiceKeyError extends Error {
  constructor() {
    super("Scheduled jobs need SUPABASE_SERVICE_ROLE_KEY.");
  }
}

/** GET handler body for /api/cron/*, called by Vercel Cron. */
export async function cronResponse(request: Request, job: JobName): Promise<Response> {
  if (!isAuthorizedCron(request.headers.get("authorization"))) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runJob(job, "cron");
    return Response.json({ ok: true, job, summary });
  } catch (err) {
    const status = err instanceof MissingServiceKeyError ? 503 : 500;
    const error = err instanceof Error ? err.message : "Job failed";
    console.error(`[cron] ${job} failed:`, error);
    return Response.json({ ok: false, job, error }, { status });
  }
}
