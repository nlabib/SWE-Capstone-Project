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
export type ConferenceStatus = Enums["conference_status"];
export type QualityTier = Enums["quality_tier"];
export type PublicationType = Enums["publication_type"];
export type FeeCategory = Enums["fee_category"];
export type CheckResult = Enums["check_result"];
export type MemberType = Enums["member_type"];
export type PaperStatus = Enums["paper_status"];
export type ParticipationStatus = Enums["participation_status"];
export type EventRole = Enums["event_role"];
export type ReimbursementStatus = Enums["reimbursement_status"];
export type FundingKind = Enums["funding_kind"];
export type JointActivityKind = Enums["joint_activity_kind"];
export type JointActivityStatus = Enums["joint_activity_status"];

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

// ---------------------------------------------------------------------------
// SDS v3 vocabularies (sponsor business justification, Oct 2026)
// ---------------------------------------------------------------------------

export const CONFERENCE_STATUS_LABELS: Record<ConferenceStatus, string> = {
  proposed: "Proposed",
  verified: "Verified",
  approved: "Approved",
  completed: "Completed",
  blacklisted: "Blacklisted",
};

export const QUALITY_TIER_LABELS: Record<QualityTier, string> = {
  a_star: "A* (flagship)",
  a: "A (excellent)",
  b: "B (good)",
  c: "C (other ranked)",
  unranked: "Unranked",
};
/** Higher is better; used for "at least tier X" filters. */
export const QUALITY_TIER_RANK: Record<QualityTier, number> = { a_star: 4, a: 3, b: 2, c: 1, unranked: 0 };

export const PUBLICATION_TYPE_LABELS: Record<PublicationType, string> = {
  proceedings: "Conference proceedings",
  journal: "Journal / special issue",
  abstract_only: "Abstract only",
  poster: "Poster",
  none: "No publication",
};

export const INDEXING_LABELS = {
  scopus: "Scopus",
  wos: "Web of Science",
  ei: "Ei Compendex",
  dblp: "DBLP",
  ieee_xplore: "IEEE Xplore",
  acm_dl: "ACM Digital Library",
  other: "Other approved index",
} as const;
export type IndexingService = keyof typeof INDEXING_LABELS;
export const INDEXING_SERVICES = Object.keys(INDEXING_LABELS) as IndexingService[];

export const ELIGIBILITY_LABELS = { student: "Students", faculty: "Faculty" } as const;
export type Eligibility = keyof typeof ELIGIBILITY_LABELS;

export const FEE_CATEGORY_LABELS: Record<FeeCategory, string> = {
  student: "Student",
  faculty: "Faculty / regular",
  member: "Society member",
  non_member: "Non-member",
  virtual: "Virtual attendance",
  other: "Other",
};

export const CHECK_RESULT_LABELS: Record<CheckResult, string> = { unknown: "Not checked", pass: "Pass", fail: "Fail" };

/** Quality checklist items (SDS v3 4.13), in display order. */
export const QUALITY_CHECKS = [
  ["organizer_legit", "Organizer is legitimate"],
  ["indexing_valid", "Indexing claims are valid"],
  ["publication_history", "Reliable publication history"],
  ["institution_approved", "Approved by the institution"],
  ["previous_editions_ok", "Previous editions ran successfully"],
  ["no_predatory_signs", "No suspicious or predatory characteristics"],
] as const;
export type QualityCheckKey = (typeof QUALITY_CHECKS)[number][0];

export const MEMBER_TYPE_LABELS: Record<MemberType, string> = { faculty: "Faculty", student: "Student", staff: "Staff" };

export const PAPER_STATUS_LABELS: Record<PaperStatus, string> = {
  planned: "Planned",
  submitted: "Submitted",
  accepted: "Accepted",
  rejected: "Rejected",
  presented: "Presented",
  published: "Published",
  indexed: "Indexed",
  withdrawn: "Withdrawn",
};

export const PARTICIPATION_STATUS_LABELS: Record<ParticipationStatus, string> = {
  requested: "Requested",
  recommended: "Recommended",
  approved: "Approved",
  declined: "Declined",
  attended: "Attended",
  cancelled: "Cancelled",
};

export const EVENT_ROLE_LABELS: Record<EventRole, string> = {
  presenter: "Presenter",
  attendee: "Attendee",
  session_chair: "Session chair",
  organizer: "Organizer",
};

export const REIMBURSEMENT_LABELS: Record<ReimbursementStatus, string> = {
  not_started: "Not started",
  submitted: "Submitted",
  approved: "Approved",
  paid: "Paid",
  denied: "Denied",
};

export const FUNDING_KIND_LABELS: Record<FundingKind, string> = {
  college: "College funding limit",
  department: "Department budget",
  faculty_development: "Faculty development fund",
  student_grant: "Student grant",
  external: "External funding",
  other: "Other",
};

export const JOINT_KIND_LABELS: Record<JointActivityKind, string> = {
  joint_paper: "Joint paper",
  shared_travel: "Shared travel / accommodation",
  group_registration: "Group registration",
  workshop: "Joint workshop",
  special_session: "Special session",
  collaboration: "Research collaboration",
  other: "Other",
};

export const JOINT_STATUS_LABELS: Record<JointActivityStatus, string> = {
  proposed: "Proposed",
  planned: "Planned",
  done: "Done",
  cancelled: "Cancelled",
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

// KSU runs on US Eastern time. "Today" is the date there, so a deadline due
// today doesn't turn into "past" at 8 pm local when UTC rolls over.
export const APP_TIME_ZONE = "America/New_York";
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's date as YYYY-MM-DD in the app's time zone (US Eastern). */
export function todayIso(today = new Date()): string {
  return localDate.format(today);
}

/** Whole days from today (US Eastern) until an ISO date. Negative when past. */
export function daysUntil(isoDate: string, today = new Date()): number {
  const start = Date.parse(`${todayIso(today)}T00:00:00Z`);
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
