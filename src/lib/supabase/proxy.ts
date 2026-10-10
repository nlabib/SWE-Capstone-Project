import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Paths that skip the sign-in redirect. /login and /signup are open to
// anyone. /api/cron is called by Vercel Cron with no session; those routes
// check CRON_SECRET themselves. /api/calendar is fetched by calendar apps;
// the secret token in its path is checked by public.calendar_feed().
const PUBLIC_PATHS = ["/login", "/signup", "/api/cron", "/api/calendar"];

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

// Redirect while keeping any auth cookies Supabase just refreshed.
function redirectTo(request: NextRequest, response: NextResponse, url: URL) {
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

// Refreshes the Supabase auth session on each request, writes any updated
// auth cookies back to the browser, and sends signed-out users to /login.
// This is an optimistic check only; pages and actions still call
// requireUser()/requireRole() from src/lib/auth/session.ts.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { pathname, search } = request.nextUrl;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let signedIn = false;
  if (url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    // Don't put code between createServerClient and getClaims(): it refreshes
    // the session if it has expired.
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
  }

  if (!signedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") loginUrl.searchParams.set("next", pathname + search);
    return redirectTo(request, response, loginUrl);
  }

  if (signedIn && (pathname === "/login" || pathname === "/signup")) {
    return redirectTo(request, response, new URL("/", request.url));
  }

  return response;
}
