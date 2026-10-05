import { cronResponse } from "@/lib/jobs/handler";

// Daily check for director reports that are due (FR-17, FR-18). Each
// subscription's frequency decides whether it goes out today.
// Scheduled in vercel.json; protected by CRON_SECRET.
export const maxDuration = 60;

export function GET(request: Request) {
  return cronResponse(request, "director_reports");
}
