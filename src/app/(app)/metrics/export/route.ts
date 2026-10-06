import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { loadMetricsInput } from "@/lib/data";
import { todayIso } from "@/lib/domain";
import { computeMetrics, metricRows } from "@/lib/metrics";
import { metricsFilter } from "../filters";

// Metrics CSV (FR-40): /metrics/export?year=2026&center=CAC
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.isActive) return new Response("Sign in to export.", { status: 401 });

  const filter = metricsFilter((k) => request.nextUrl.searchParams.get(k));
  const rows = metricRows(computeMetrics(await loadMetricsInput(), filter));
  const csv = toCsv(
    ["Group", "Metric", "Value", "How it's calculated", "Year", "Center"],
    rows.map((r) => [r.group, r.label, r.value, r.formula, filter.year ?? "All", filter.center ?? "All"]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ccse-metrics-${todayIso()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
