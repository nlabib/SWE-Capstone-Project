import type { InformationStatus, PlanningStatus, VerificationStatus } from "@/lib/domain";
import type { ReactNode } from "react";

type Tone = "gray" | "blue" | "green" | "amber" | "red" | "purple";

const tones: Record<Tone, string> = {
  gray: "bg-zinc-100 text-zinc-700",
  blue: "bg-blue-50 text-blue-800",
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-900",
  red: "bg-red-50 text-red-800",
  purple: "bg-violet-50 text-violet-800",
};

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

const infoTone: Record<InformationStatus, Tone> = {
  "Not Researched": "gray",
  "Information Not Yet Published": "purple",
  "Partial Information Available": "blue",
  Complete: "green",
  "Needs Verification": "amber",
};

export function InfoStatusBadge({ status }: { status: InformationStatus }) {
  return <Badge tone={infoTone[status]}>{status}</Badge>;
}

const planningTone: Record<PlanningStatus, Tone> = {
  Identified: "gray",
  "Under Evaluation": "blue",
  Interested: "blue",
  "Tentatively Planned": "amber",
  Approved: "green",
  "Not Attending": "red",
  Attended: "purple",
};

export function PlanningStatusBadge({ status }: { status: PlanningStatus }) {
  return <Badge tone={planningTone[status]}>{status}</Badge>;
}

const verificationTone: Record<VerificationStatus, Tone> = {
  Verified: "green",
  "Needs Verification": "amber",
  Internal: "gray",
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return <Badge tone={verificationTone[status]}>{status}</Badge>;
}
