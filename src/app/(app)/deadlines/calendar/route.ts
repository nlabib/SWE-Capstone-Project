import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { calendarEvents, calendarName } from "@/lib/calendar";
import { listCalendarEntries } from "@/lib/data";
import { todayIso } from "@/lib/domain";
import { buildCalendar } from "@/lib/ics";
import { ACTIVE_PARTICIPATION } from "@/lib/joint";

// Calendar download (FR-29): /deadlines/calendar?scope=all | mine | <center code>.
// "mine" covers editions the user has asked to attend. The subscription feed
// at /api/calendar/<token> serves the same events.
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.isActive) return new Response("Sign in to download the calendar.", { status: 401 });

  // Scope ends up in the file name header, so keep it to plain characters.
  const scope = (request.nextUrl.searchParams.get("scope") || "all").replace(/[^\w-]/g, "").slice(0, 40) || "all";
  const { deadlines, editions, participation } = await listCalendarEntries(user.id);

  const events = calendarEvents(
    {
      deadlines: deadlines.map((d) => {
        const c = d.conference_editions.conferences;
        return {
          id: d.id,
          editionId: d.edition_id,
          dueDate: d.due_date,
          type: d.deadline_types?.label ?? "Deadline",
          center: d.centers?.code ?? null,
          completed: d.completed_at != null,
          conferenceId: c.id,
          name: c.name,
          acronym: c.acronym,
          year: d.conference_editions.year,
          conferenceCenters: c.conference_center_interests.map((i) => i.centers?.code).filter((x): x is string => !!x),
        };
      }),
      editions: editions.map((e) => ({
        id: e.id,
        year: e.year,
        start: e.start_date!,
        end: e.end_date,
        place: [e.city, e.country].filter(Boolean).join(", ") || null,
        url: e.edition_url,
        conferenceId: e.conferences.id,
        name: e.conferences.name,
        acronym: e.conferences.acronym,
        centers: e.conferences.conference_center_interests.map((i) => i.centers?.code).filter((c): c is string => !!c),
      })),
      mine: new Set(
        participation.filter((p) => p.person_id === user.id && ACTIVE_PARTICIPATION.includes(p.status)).map((p) => p.edition_id),
      ),
    },
    scope,
    request.nextUrl.origin,
  );

  return new Response(buildCalendar(calendarName(scope), events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ccse-${scope.toLowerCase()}-${todayIso()}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
