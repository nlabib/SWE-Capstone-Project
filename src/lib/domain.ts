import type { Database } from "./supabase/database.types";

// Labels and helpers for the database vocabularies (SDS sections 4 and 5).
// Enums are fixed in the schema; planning statuses, deadline types, themes
// and centers are lookup tables that admins can change, so pages read those
// from the database instead.

type Enums = Database["public"]["Enums"];
export type InformationStatus = Enums["information_status"];
export type ConferenceFormat = Enums["conference_format"];
export type VerificationStatus = Enums["verification_status"];
export type RelevanceLevel = Enums["relevance_level"];
export type ReportFrequency = Enums["report_frequency"];
export type FollowUpStatus = Enums["follow_up_status"];
export type AttendAgain = Enums["attend_again"];
export type ReviewStatus = Enums["review_status"];

export const INFORMATION_STATUS_LABELS: Record<InformationStatus, string> = {
  not_researched: "Not Researched",
  not_yet_published: "Information Not Yet Published",
  partial: "Partial Information Available",
  complete: "Complete",
  needs_verification: "Needs Verification",
};

export const FORMAT_LABELS: Record<ConferenceFormat, string> = {
  in_person: "In Person",
  virtual: "Virtual",
  hybrid: "Hybrid",
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  unverified: "Needs Verification",
  verified: "Verified",
  rejected: "Rejected",
  stale: "Stale",
};

export const RELEVANCE_LABELS: Record<RelevanceLevel, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  potential: "Potential",
};

export const FREQUENCY_LABELS: Record<ReportFrequency, string> = {
  weekly: "Weekly",
  biweekly: "Every two weeks",
  monthly: "Monthly",
  quarterly: "Quarterly",
};

export const FOLLOW_UP_LABELS: Record<FollowUpStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  done: "Complete",
  cancelled: "Cancelled",
};

export const ATTEND_AGAIN_LABELS: Record<AttendAgain, string> = {
  yes: "Yes",
  no: "No",
  maybe: "Needs Discussion",
};

export const REPORT_SECTIONS = {
  new_conferences: "Newly added conferences",
  under_evaluation: "Under evaluation",
  upcoming_deadlines: "Upcoming deadlines",
  decisions_required: "Decisions required",
  planned: "Planned / approved",
  budget: "Estimated budget",
  recent_outcomes: "Recent outcomes",
  follow_ups: "Follow-up actions",
} as const;

/** Free-text outcome report fields (SDS 4.10); final set is sponsor-defined. */
export const OUTCOME_TEXT_FIELDS = [
  ["contacts", "Contacts made"],
  ["organizations_engaged", "Companies / organizations engaged"],
  ["partnership_opportunities", "Partnership opportunities"],
  ["research_leads", "Sponsored-research leads"],
  ["student_opportunities", "Student opportunities"],
  ["speaking_invitations", "Speaking invitations"],
  ["insights", "Trends / technology insights"],
  ["recommended_follow_up", "Recommended follow-up"],
  ["overall_assessment", "Overall assessment"],
] as const;

export const RATINGS = ["not_rated", "low", "medium", "high"] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_LABELS: Record<Rating, string> = {
  not_rated: "Not Rated",
  low: "Low",
  medium: "Medium",
  high: "High",
};

/** Turn a label map into select options. */
export function options<K extends string>(labels: Record<K, string>) {
  return (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));
}

/** Today's date as YYYY-MM-DD in UTC. */
export function todayIso(today = new Date()): string {
  return today.toISOString().slice(0, 10);
}

/** Whole days from today (UTC) until an ISO date. Negative when past. */
export function daysUntil(isoDate: string, today = new Date()): number {
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMoney(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** "CAC, CDSA" from a list of center codes, or a fallback. */
export function centerList(codes: string[], fallback = "—"): string {
  return codes.length ? codes.join(", ") : fallback;
}
