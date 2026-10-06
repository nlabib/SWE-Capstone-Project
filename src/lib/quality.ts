import type { CheckResult, ConferenceStatus, QualityCheckKey } from "./domain";

// Automatic conference quality warnings (SDS v3 section 4.13, FR-39).
// Thresholds are the defaults in the SDS, pending sponsor confirmation.

export const SHORT_REVIEW_DAYS = 28;
export const EXCESSIVE_CHARGE_USD = 1000;
export const REPEATED_CHANGES = 2;

export type WarningCode =
  | "blacklisted"
  | "short_review"
  | "unclear_organizer"
  | "unverified_indexing"
  | "excessive_charges"
  | "repeated_changes"
  | "poor_history";

export interface QualityWarning {
  code: WarningCode;
  title: string;
  detail: string;
  /** Blocking warnings show in red; the rest in amber. */
  blocking: boolean;
}

export interface QualityInput {
  status: ConferenceStatus;
  organizer: string | null;
  checks: Partial<Record<QualityCheckKey, CheckResult>> | null;
  edition?: {
    indexing: string[];
    indexingVerified: boolean;
    publicationCharge: number | null;
    scheduleChangeCount: number;
    /** Deadline dates by deadline type code, YYYY-MM-DD. */
    deadlines: Record<string, string | undefined>;
  } | null;
  /** attend_again of the most recent outcome report, if any. */
  latestAttendAgain?: "yes" | "no" | "maybe" | null;
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function qualityWarnings(input: QualityInput): QualityWarning[] {
  const out: QualityWarning[] = [];
  const checks = input.checks ?? {};
  const e = input.edition;

  if (input.status === "blacklisted") {
    out.push({
      code: "blacklisted",
      title: "Blacklisted",
      detail: "The research office marked this conference as blacklisted. Do not plan attendance.",
      blocking: true,
    });
  }

  if (e) {
    const submit = e.deadlines.full_paper_submission ?? e.deadlines.abstract_submission;
    const notify = e.deadlines.acceptance_notification;
    if (submit && notify) {
      const days = daysBetween(submit, notify);
      if (days >= 0 && days < SHORT_REVIEW_DAYS) {
        out.push({
          code: "short_review",
          title: "Unrealistically short review period",
          detail: `Only ${days} day${days === 1 ? "" : "s"} between submission and notification (under ${SHORT_REVIEW_DAYS}).`,
          blocking: false,
        });
      }
    }
  }

  if (!input.organizer?.trim() || checks.organizer_legit === "fail") {
    out.push({
      code: "unclear_organizer",
      title: "Unclear organizer",
      detail: checks.organizer_legit === "fail" ? "The organizer check failed." : "No organizer is recorded.",
      blocking: false,
    });
  }

  if (checks.indexing_valid === "fail" || (e && e.indexing.length > 0 && !e.indexingVerified)) {
    out.push({
      code: "unverified_indexing",
      title: "Unverifiable indexing claims",
      detail:
        checks.indexing_valid === "fail"
          ? "The indexing check failed."
          : "Indexing is claimed but nobody has verified it yet.",
      blocking: false,
    });
  }

  if (e?.publicationCharge != null && e.publicationCharge > EXCESSIVE_CHARGE_USD) {
    out.push({
      code: "excessive_charges",
      title: "Excessive publication charges",
      detail: `Publication charges of ${e.publicationCharge.toLocaleString("en-US")} exceed ${EXCESSIVE_CHARGE_USD.toLocaleString("en-US")}.`,
      blocking: false,
    });
  }

  if (e && e.scheduleChangeCount >= REPEATED_CHANGES) {
    out.push({
      code: "repeated_changes",
      title: "Repeated date or venue changes",
      detail: `Dates or venue changed ${e.scheduleChangeCount} times since first recorded.`,
      blocking: false,
    });
  }

  if (checks.previous_editions_ok === "fail" || checks.publication_history === "fail" || input.latestAttendAgain === "no") {
    out.push({
      code: "poor_history",
      title: "Poor historical record",
      detail:
        input.latestAttendAgain === "no"
          ? "The latest outcome report recommended not attending again."
          : "Previous editions or the publication history failed verification.",
      blocking: false,
    });
  }

  return out;
}
