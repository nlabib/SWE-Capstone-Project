import type { NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { listEditionExportRows } from "@/lib/data";

// Manual filtered CSV export (FR-19): /reports/export?center=CAC&year=2027&upcoming=1
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const center = params.get("center");
  const year = Number(params.get("year")) || null;
  const upcomingOnly = params.get("upcoming") === "1";
  const plannedOnly = params.get("planned") === "1";
  const today = new Date().toISOString().slice(0, 10);

  const rows = (await listEditionExportRows()).filter(
    (r) =>
      (!center || center === "all" || r.centers === center || r.centers === "Both") &&
      (!year || r.year === year) &&
      (!upcomingOnly || r.nextDeadlineDate != null) &&
      (!plannedOnly || r.planningStatus != null),
  );

  const csv = toCsv(
    ["Conference", "Acronym", "Centers", "Themes", "Year", "Start date", "Location", "Information status", "Planning status", "Next upcoming deadline"],
    rows.map((r) => [
      r.conference,
      r.acronym,
      r.centers,
      r.themes.join("; "),
      r.year,
      r.startDate,
      r.location,
      r.informationStatus,
      r.planningStatus,
      r.nextDeadline,
    ]),
  );

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ccse-conferences-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
