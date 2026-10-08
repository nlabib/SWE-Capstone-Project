"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { getEmailSender } from "@/lib/email/sender";
import { MissingServiceKeyError, runJob } from "@/lib/jobs/handler";
import { runReports } from "@/lib/jobs/reports";
import { recordRun, type JobName } from "@/lib/jobs/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, ok, type FormState } from "@/lib/forms";

function describe(job: JobName, summary: Record<string, unknown>): string {
  const note = typeof summary.emailNote === "string" ? ` ${summary.emailNote}` : "";
  if (job === "deadline_alerts") {
    const s = summary as { alertsRaised: number; alertsRetried?: number; emailsSent: number; emailsSkipped: number; emailsFailed: number };
    const retried = s.alertsRetried ? `, retried ${s.alertsRetried}` : "";
    return `Raised ${s.alertsRaised} alert${s.alertsRaised === 1 ? "" : "s"}${retried}; ${s.emailsSent} email(s) sent, ${s.emailsSkipped} skipped, ${s.emailsFailed} failed.${note}`;
  }
  if (job === "site_recheck") {
    const r = summary as { due: number; checked: number; withChanges: number; unchanged: number; failed: number; deferred: number };
    if (r.due === 0) return "Every conference website was checked in the last 30 days. Nothing to do.";
    const deferred = r.deferred ? ` ${r.deferred} left for the next run.` : "";
    return `Checked ${r.checked} site(s): ${r.withChanges} with new details for review, ${r.unchanged} unchanged, ${r.failed} couldn't load.${deferred}`;
  }
  const s = summary as { due: number; sent: number; skipped: number; failed: number };
  return `${s.due} report(s) due; ${s.sent} sent, ${s.skipped} skipped, ${s.failed} failed.${note}`;
}

/** "Run now" on the Admin notifications page: the same run the cron does. */
export async function runJobNow(job: JobName): Promise<FormState> {
  await requirePermission("admin:manage");
  try {
    const summary = await runJob(job, "manual");
    revalidatePath("/", "layout");
    return ok(describe(job, summary as unknown as Record<string, unknown>));
  } catch (err) {
    if (err instanceof MissingServiceKeyError) return fail(err.message);
    return fail(err instanceof Error ? err.message : "The job failed.");
  }
}

/** Send one director report now, whether or not it's due. */
export async function sendReportNow(subscriptionId: string): Promise<FormState> {
  await requirePermission("reports:configure");
  const db = createAdminClient();
  if (!db) return fail(new MissingServiceKeyError().message);
  const sender = getEmailSender();
  if (!sender.configured) return fail("Email needs an API key (RESEND_API_KEY). Nothing was sent.");
  try {
    const summary = await recordRun(db, "director_reports", "manual", () => runReports(db, sender, { onlyId: subscriptionId }));
    revalidatePath("/", "layout");
    if (summary.sent === 1) return ok("Report sent.");
    return fail(summary.emailNote ?? "The report wasn't sent.");
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Sending failed.");
  }
}
