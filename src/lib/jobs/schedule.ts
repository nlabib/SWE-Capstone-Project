import type { ReportFrequency } from "@/lib/domain";

// Date rules for the scheduled jobs. Pure functions so they can be tested.

const DAY = 86_400_000;

export const FREQUENCY_DAYS: Record<ReportFrequency, number> = {
  weekly: 7,
  biweekly: 14,
  monthly: 30,
  quarterly: 91,
};

/** When a subscription is next due after a send at `from`. */
export function nextSendAt(frequency: ReportFrequency, from: Date): Date {
  const next = new Date(from);
  if (frequency === "monthly" || frequency === "quarterly") {
    // Jan 31 + 1 month is Feb 28/29, not Mar 3: move from day 1, then clamp.
    const day = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + (frequency === "monthly" ? 1 : 3));
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(day, lastDay));
  } else next.setTime(next.getTime() + FREQUENCY_DAYS[frequency] * DAY);
  // Cron runs once a day; leave an hour of slack so a send at 13:05 is due
  // again by 13:00 next cycle.
  next.setTime(next.getTime() - 60 * 60 * 1000);
  return next;
}

/** A subscription is due when it has never been scheduled or its time has come. */
export function isDue(sub: { is_enabled: boolean; next_send_at: string | null }, now: Date): boolean {
  return sub.is_enabled && (sub.next_send_at == null || new Date(sub.next_send_at) <= now);
}

/** Start of the "since the last report" window. */
export function reportSince(sub: { last_sent_at: string | null; frequency: ReportFrequency }, now: Date): Date {
  if (sub.last_sent_at) return new Date(sub.last_sent_at);
  return new Date(now.getTime() - FREQUENCY_DAYS[sub.frequency] * DAY);
}

/**
 * The reminder window a deadline `daysLeft` away is in: the smallest
 * configured window that still covers it. 20 days out with 90/60/30/14/7
 * gives 30. Null when it's past or beyond every window.
 */
export function reminderWindow(daysLeft: number, windows: readonly number[]): number | null {
  if (daysLeft < 0) return null;
  const covering = windows.filter((w) => w >= daysLeft);
  return covering.length ? Math.min(...covering) : null;
}

/** YYYY-MM-DD `days` after an ISO date (UTC). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY).toISOString().slice(0, 10);
}
