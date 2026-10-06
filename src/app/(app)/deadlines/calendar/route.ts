import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { listCalendarEntries } from "@/lib/data";
import { todayIso } from "@/lib/domain";
import { buildCalendar, type CalendarEvent } from "@/lib/ics";
import { ACTIVE_PARTICIPATION } from "@/lib/joint";

// Calendar download (FR-29): /deadlines/calendar?scope=all | mine | <center code>.
// "mine" covers editions the user has asked to attend.
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.isActive) return new Response("Sign in to download the calendar.", { status: 401 });

  const scope = request.nextUrl.searchParams.get("scope") || "all";
  const { deadlines, editions, participation } = await listCalendarEntries();
  const origin = request.nextUrl.origin;

  const mine = new Set(
    participation.filter((p) => p.person_id === user.id && ACTIVE_PARTICIPATION.includes(p.status)).map((p) => p.edition_id),
  );
  const editionCenters = new Map(
    editions.map((e) => [e.id, e.conferences.conference_center_interests.map((i) => i.centers?.code).filter(Boolean)]),
  );
  const wanted = (editionId: string, center?: string | null) =>
    scope === "all" ||
    (scope === "mine" ? mine.has(editionId) : center ? center === scope : (editionCenters.get(editionId) ?? []).includes(scope));

  const events: CalendarEvent[] = [
    ...editions
      .filter((e) => wanted(e.id))
      .map((e) => ({
        uid: `edition-${e.id}`,
        title: `${e.conferences.acronym || e.conferences.name} ${e.year}`,
        start: e.start_date!,
        end: e.end_date,
        description: [e.conferences.name, [e.city, e.country].filter(Boolean).join(", ")].filter(Boolean).join("\n"),
        url: e.edition_url ?? `${origin}/catalog/${e.conferences.id}`,
      })),
    ...deadlines
      .filter((d) => wanted(d.edition_id, d.centers?.code))
      .map((d) => {
        const c = d.conference_editions.conferences;
        return {
          uid: `deadline-${d.id}`,
          title: `${d.deadline_types?.label ?? "Deadline"}: ${c.acronym || c.name} ${d.conference_editions.year}`,
          start: d.due_date,
          description: d.centers ? `For ${d.centers.code}` : "For all centers",
          url: `${origin}/catalog/${c.id}`,
        };
      }),
  ];

  const label = scope === "all" ? "All" : scope === "mine" ? "Mine" : scope;
  return new Response(buildCalendar(`CCSE conferences (${label})`, events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ccse-${scope.toLowerCase()}-${todayIso()}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
