// UI-side domain types and vocabularies from the SDS (sections 4 and 5).
// Representative terms only: final vocabularies are sponsor-defined and will
// be configurable from Admin once the database tables exist.

export const CENTERS = ["CAC", "CDSA"] as const;
export type Center = (typeof CENTERS)[number];

/** Which centers a record is relevant to. "Both" means CAC and CDSA. */
export type CenterScope = Center | "Both" | "CCSE";

export const INFORMATION_STATUSES = [
  "Not Researched",
  "Information Not Yet Published",
  "Partial Information Available",
  "Complete",
  "Needs Verification",
] as const;
export type InformationStatus = (typeof INFORMATION_STATUSES)[number];

export const PLANNING_STATUSES = [
  "Identified",
  "Under Evaluation",
  "Interested",
  "Tentatively Planned",
  "Approved",
  "Not Attending",
  "Attended",
] as const;
export type PlanningStatus = (typeof PLANNING_STATUSES)[number];

export const DEADLINE_TYPES = [
  "Call for Papers",
  "Abstract Submission",
  "Speaking Proposal",
  "Early Registration",
  "Final Registration",
  "Sponsorship / Exhibitor",
  "Internal Travel Approval",
  "Hotel",
  "Other",
] as const;
export type DeadlineType = (typeof DEADLINE_TYPES)[number];

export const THEMES = [
  "AI",
  "Data Science",
  "Cybersecurity",
  "Software Engineering",
  "Cloud Computing",
  "Healthcare",
  "Logistics",
  "Manufacturing",
  "Intellectual Property",
  "FinTech",
  "Government",
  "Undergraduate Research",
  "Statistics",
] as const;

export const ALERT_WINDOWS_DAYS = [90, 60, 30, 14, 7] as const;

export const EDITION_FORMATS = ["Unknown", "In Person", "Virtual", "Hybrid"] as const;
export type EditionFormat = (typeof EDITION_FORMATS)[number];

export type VerificationStatus = "Verified" | "Needs Verification" | "Internal";

/** Stable conference identity that persists across years. */
export interface Conference {
  id: string;
  name: string;
  acronym: string | null;
  organizer: string | null;
  officialWebsite: string | null;
  description: string | null;
  recurring: boolean;
  themes: string[];
  centers: CenterScope;
  active: boolean;
}

/** One occurrence/year of a conference. Unknown values stay null. */
export interface ConferenceEdition {
  id: string;
  conferenceId: string;
  year: number;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  format: EditionFormat;
  editionWebsite: string | null;
  informationStatus: InformationStatus;
  sourceUrl: string | null;
  lastVerifiedAt: string | null;
}

export interface Deadline {
  id: string;
  editionId: string;
  type: DeadlineType;
  date: string;
  center: CenterScope;
  verification: VerificationStatus;
  alertWindowsDays: number[];
}

export interface PlanningRecord {
  id: string;
  editionId: string;
  center: Center;
  status: PlanningStatus;
  registration: number | null;
  travel: number | null;
  lodging: number | null;
  other: number | null;
  fundingSource: string | null;
  expectedAttendees: number | null;
}

export interface ReportSubscription {
  id: string;
  recipient: string;
  center: Center;
  frequency: "Weekly" | "Monthly";
  period: "Next 30 days" | "Next 90 days" | "Current planning cycle";
  enabled: boolean;
}

export interface FollowUpAction {
  id: string;
  editionId: string;
  action: string;
  owner: string;
  dueDate: string;
  status: "Open" | "In Progress" | "Complete";
}

export interface ActionItem {
  id: string;
  label: string;
  center: CenterScope;
  informationStatus: InformationStatus;
  nextAction: string;
  href: string;
}

/** Whole days from today (UTC) until an ISO date. Negative when past. */
export function daysUntil(isoDate: string, today = new Date()): number {
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

export function formatDate(isoDate: string | null): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMoney(amount: number | null): string {
  if (amount == null) return "—";
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
