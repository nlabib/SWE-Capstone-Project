import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { calendarEvents, calendarName, entriesFromFeed } from "@/lib/calendar";
import { buildCalendar } from "@/lib/ics";
import type { Database } from "@/lib/supabase/database.types";

// Calendar subscription feed (FR-29, SCRUM-91): /api/calendar/<token>?scope=mine.
// Calendar apps fetch it without a session, so the secret token in the path
// is the only key. public.calendar_feed() checks it and returns nothing for
// an unknown token or an inactive account. Each person makes or resets
// their link on the Deadlines page.
export async function GET(request: NextRequest, { params }: RouteContext<"/api/calendar/[token]">) {
  const { token } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response("Calendar feeds aren't set up.", { status: 503 });

  const supabase = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.rpc("calendar_feed", { feed_token: token.replace(/\.ics$/, "") });
  if (error) {
    console.error("[calendar feed]", error.message);
    return new Response("Couldn't load the calendar.", { status: 500 });
  }
  if (!data) return new Response("This calendar link isn't valid anymore. Make a new one on the Deadlines page.", { status: 404 });

  const scope = request.nextUrl.searchParams.get("scope") || "mine";
  const events = calendarEvents(entriesFromFeed(data), scope, request.nextUrl.origin);
  return new Response(buildCalendar(calendarName(scope), events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="ccse-conferences.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
}
