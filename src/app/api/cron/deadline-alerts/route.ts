import { cronResponse } from "@/lib/jobs/handler";

// Daily scan for deadline reminders and new-conference notices (FR-15, FR-16).
// Scheduled in vercel.json; protected by CRON_SECRET.
export const maxDuration = 60;

export function GET(request: Request) {
  return cronResponse(request, "deadline_alerts");
}
