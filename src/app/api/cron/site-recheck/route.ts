import { cronResponse } from "@/lib/jobs/handler";

// Daily recheck of known conference websites (FR-05, SCRUM-41). New details
// land in the Discover review queue. Scheduled in vercel.json; protected by
// CRON_SECRET.
export const maxDuration = 60;

export function GET(request: Request) {
  return cronResponse(request, "site_recheck");
}
