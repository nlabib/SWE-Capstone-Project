// Shared fixtures for the legacy import tests.
import type { Op, Snapshot } from "./plan.ts";

export function seedSnapshot(): Snapshot {
  return {
    centers: [
      { id: "c-cac", code: "CAC", name: "Center for Applied Computing" },
      { id: "c-cdsa", code: "CDSA", name: "Center for Data Science and Analytics" },
      { id: "c-ccse", code: "CCSE", name: "College of Computing and Software Engineering (broader interest)" },
    ],
    themes: ["Artificial Intelligence", "Data Science", "Cybersecurity", "Software Engineering", "Cloud Computing", "Healthcare", "Logistics", "Government"].map(
      (name, i) => ({ id: `t-${i}`, name }),
    ),
    deadlineTypes: [
      { code: "call_for_papers", label: "Call for Papers" },
      { code: "abstract_submission", label: "Abstract Submission" },
      { code: "early_registration", label: "Early Registration" },
      { code: "final_registration", label: "Final Registration" },
    ],
    planningStatuses: [
      { code: "identified", label: "Identified" },
      { code: "tentatively_planned", label: "Tentatively Planned" },
      { code: "attended", label: "Attended" },
    ],
    conferences: [],
    editions: [],
    conferenceThemes: [],
    centerInterests: [],
    deadlines: [],
    sources: [],
    planningRecords: [],
  };
}

/** Applies a plan's writes to a snapshot in memory, the way the database would. */
export function applyToSnapshot(snap: Snapshot, ops: Op[]): Snapshot {
  const s: Snapshot = structuredClone(snap);
  for (const op of ops) {
    if (op.kind === "update") {
      const list = (op.table === "conferences" ? s.conferences : s.editions) as unknown as Record<string, unknown>[];
      Object.assign(list.find((r) => r.id === op.id)!, op.set);
      continue;
    }
    const r = op.row as never;
    switch (op.table) {
      case "conferences":
        s.conferences.push(r);
        break;
      case "conference_editions":
        s.editions.push(r);
        break;
      case "conference_themes":
        s.conferenceThemes.push(r);
        break;
      case "conference_center_interests":
        s.centerInterests.push(r);
        break;
      case "deadlines":
        s.deadlines.push(r);
        break;
      case "source_evidence":
        s.sources.push(r);
        break;
      case "planning_records":
        s.planningRecords.push(r);
        break;
    }
  }
  return s;
}
