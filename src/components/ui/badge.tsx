import {
  FOLLOW_UP_LABELS,
  INFORMATION_STATUS_LABELS,
  VERIFICATION_LABELS,
  type FollowUpStatus,
  type InformationStatus,
  type VerificationStatus,
} from "@/lib/domain";
import type { ReactNode } from "react";

type Tone = "gray" | "blue" | "green" | "amber" | "red" | "purple";

const tones: Record<Tone, string> = {
  gray: "bg-zinc-100 text-zinc-700 ring-zinc-500/15",
  blue: "bg-blue-50 text-blue-800 ring-blue-600/15",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/25",
  red: "bg-red-50 text-red-800 ring-red-600/15",
  purple: "bg-violet-50 text-violet-800 ring-violet-600/15",
};

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  );
}

const infoTone: Record<InformationStatus, Tone> = {
  not_researched: "gray",
  not_yet_published: "purple",
  partial: "blue",
  complete: "green",
  needs_verification: "amber",
};

export function InfoStatusBadge({ status }: { status: InformationStatus }) {
  return <Badge tone={infoTone[status]}>{INFORMATION_STATUS_LABELS[status]}</Badge>;
}

// Planning statuses are a lookup table, so colour by the seeded codes and
// fall back to gray for any an admin adds later.
const planningTone: Record<string, Tone> = {
  identified: "gray",
  under_evaluation: "blue",
  interested: "blue",
  tentatively_planned: "amber",
  approved: "green",
  not_attending: "red",
  attended: "purple",
};

export function PlanningStatusBadge({ code, label }: { code: string; label: string }) {
  return <Badge tone={planningTone[code] ?? "gray"}>{label}</Badge>;
}

const verificationTone: Record<VerificationStatus, Tone> = {
  unverified: "amber",
  verified: "green",
  rejected: "red",
  stale: "gray",
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return <Badge tone={verificationTone[status]}>{VERIFICATION_LABELS[status]}</Badge>;
}

const followUpTone: Record<FollowUpStatus, Tone> = {
  open: "amber",
  in_progress: "blue",
  done: "green",
  cancelled: "gray",
};

export function FollowUpBadge({ status }: { status: FollowUpStatus }) {
  return <Badge tone={followUpTone[status]}>{FOLLOW_UP_LABELS[status]}</Badge>;
}
