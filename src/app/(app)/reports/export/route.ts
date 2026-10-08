import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { listEditionExportRows } from "@/lib/data";
import { INFORMATION_STATUS_LABELS, todayIso } from "@/lib/domain";

// Manual filtered CSV export (FR-19): /reports/export?center=CAC&year=2027&theme=Cybersecurity&upcoming=1
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.isActive) return new Response("Sign in to export.", { status: 401 });

  const params = request.nextUrl.searchParams;
  const center = params.get("center");
  const year = Number(params.get("year")) || null;
  const upcomingOnly = params.get("upcoming") === "1";
  const plannedOnly = params.get("planned") === "1";
  const theme = params.get("theme")?.trim().toLowerCase() || null;

  const rows = (await listEditionExportRows()).filter(
    (r) =>
      (!center || center === "all" || r.centers.includes(center)) &&
      (!year || r.year === year) &&
      (!theme || r.themes.some((t) => t.toLowerCase() === theme)) &&
      (!upcomingOnly || r.nextDeadline != null) &&
      (!plannedOnly || r.planning.length > 0),
  );

  const csv = toCsv(
    ["Conference", "Acronym", "Centers", "Themes", "Year", "Start date", "End date", "Location", "Information status", "Planning status", "Next upcoming deadline"],
    rows.map((r) => [
      r.conference,
      r.acronym,
      r.centers.join("; "),
      r.themes.join("; "),
      r.year,
      r.startDate,
      r.endDate,
      r.location,
      INFORMATION_STATUS_LABELS[r.informationStatus],
      r.planning.join("; "),
      r.nextDeadline,
    ]),
  );

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ccse-conferences-${todayIso()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
