import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { buildReport, listSubscriptionsForJob, loadReportData } from "@/lib/jobs/reports";
import { createClient } from "@/lib/supabase/server";

// CSV a director report would attach today: /admin/notifications/report-csv?id=<subscription>
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.isActive || !can(user.role, "reports:configure")) {
    return new Response("Only admins can preview reports.", { status: 403 });
  }
  const db = await createClient();
  const id = request.nextUrl.searchParams.get("id");
  const sub = (await listSubscriptionsForJob(db)).find((s) => s.id === id);
  if (!sub) return new Response("Subscription not found or paused.", { status: 404 });

  const now = new Date();
  const report = buildReport({ ...sub, include_csv: true }, await loadReportData(db, now), now);
  return new Response(report.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${report.csvFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
