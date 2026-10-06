import type { ParticipationStatus } from "./domain";
import { terms } from "./recommend";

// Joint planning between the centers (SDS v3 section 4.15, FR-38).

/** Statuses that mean someone still plans to go (or went). */
export const ACTIVE_PARTICIPATION: ParticipationStatus[] = ["requested", "recommended", "approved", "attended"];
export const GROUP_REGISTRATION_MIN = 3;

export interface Participant {
  editionId: string;
  personId: string;
  name: string;
  center: string;
  status: ParticipationStatus;
  sharesTravel: boolean;
  sharesLodging: boolean;
}

export type JointSuggestion = "shared_travel" | "joint_paper" | "group_registration";

export interface EditionJointPlan {
  editionId: string;
  centers: string[];
  people: Participant[];
  suggestions: JointSuggestion[];
}

/**
 * Per edition: who is going from each center, and what the sponsor's rules
 * suggest. Both centers attending -> shared travel and a possible joint paper;
 * three or more people -> negotiate group registration.
 */
export function jointPlans(participants: Participant[]): EditionJointPlan[] {
  const byEdition = new Map<string, Participant[]>();
  for (const p of participants) {
    if (!ACTIVE_PARTICIPATION.includes(p.status)) continue;
    byEdition.set(p.editionId, [...(byEdition.get(p.editionId) ?? []), p]);
  }
  return [...byEdition.entries()].map(([editionId, people]) => {
    const centers = [...new Set(people.map((p) => p.center))].sort();
    const suggestions: JointSuggestion[] = [];
    if (centers.length >= 2) suggestions.push("shared_travel", "joint_paper");
    else if (people.filter((p) => p.sharesTravel || p.sharesLodging).length >= 2) suggestions.push("shared_travel");
    if (people.length >= GROUP_REGISTRATION_MIN) suggestions.push("group_registration");
    return { editionId, centers, people, suggestions };
  });
}

export interface Researcher {
  id: string;
  name: string;
  center: string | null;
  interests: string[];
}

/** Researchers whose interests overlap the given text, with the shared terms. */
export function expertiseMatches(topic: string, researchers: Researcher[]) {
  const wanted = new Set(terms(topic));
  return researchers
    .map((r) => {
      const shared = [...new Set(r.interests.flatMap(terms))].filter((t) => wanted.has(t));
      return { researcher: r, shared };
    })
    .filter((m) => m.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || a.researcher.name.localeCompare(b.researcher.name));
}
