// Readable summaries of audit_log rows (SCRUM-45). The audit trigger stores
// the whole row for inserts and deletes, and {field: {old, new}} for updates.

export const TABLE_LABELS: Record<string, string> = {
  conferences: "Conference",
  conference_editions: "Edition",
  conference_center_interests: "Center relevance",
  conference_quality_checks: "Quality check",
  deadlines: "Deadline",
  edition_fees: "Registration fee",
  source_evidence: "Source",
  intake_submissions: "Intake submission",
  extraction_suggestions: "Extracted value",
  evaluation_criteria: "Selection criterion",
  edition_evaluations: "Edition rating",
  planning_records: "Planning record",
  funding_sources: "Funding source",
  papers: "Paper",
  participation_requests: "Participation request",
  joint_activities: "Joint activity",
  outcome_reports: "Outcome report",
  follow_up_actions: "Follow-up",
  alert_configurations: "Alert setting",
  report_subscriptions: "Report email",
  profiles: "User",
};

// Bookkeeping columns nobody needs to read in a change summary.
const HIDDEN = new Set(["id", "created_at", "updated_at", "created_by", "submitted_by", "search_vector"]);
const TITLE_FIELDS = ["name", "title", "edition_label", "label", "full_name", "email", "recipient_email", "action", "url"];

export type FieldChange = { field: string; before: string; after: string };

function label(field: string): string {
  const t = field.replace(/_id$/, "").replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function formatValue(v: unknown): string {
  if (v == null || v === "") return "blank";
  if (Array.isArray(v)) return v.length ? v.map((x) => formatValue(x)).join(", ") : "none";
  if (typeof v === "boolean") return v ? "yes" : "no";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 120 ? `${s.slice(0, 119)}…` : s;
}

export function describeChange(action: "INSERT" | "UPDATE" | "DELETE", changed: unknown): { title: string | null; fields: FieldChange[] } {
  const data = changed && typeof changed === "object" && !Array.isArray(changed) ? (changed as Record<string, unknown>) : {};
  if (action === "UPDATE") {
    const fields = Object.entries(data)
      .filter(([k]) => !HIDDEN.has(k))
      .map(([k, v]) => {
        const pair = (v && typeof v === "object" ? v : {}) as { old?: unknown; new?: unknown };
        return { field: label(k), before: formatValue(pair.old), after: formatValue(pair.new) };
      });
    return { title: null, fields };
  }
  const titleKey = TITLE_FIELDS.find((k) => typeof data[k] === "string" && data[k]);
  const title = titleKey ? formatValue(data[titleKey]) : typeof data.year === "number" ? String(data.year) : null;
  // For an added or removed row, list what it held, skipping blanks.
  const fields = Object.entries(data)
    .filter(([k, v]) => !HIDDEN.has(k) && k !== titleKey && v != null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .slice(0, 12)
    .map(([k, v]) => ({ field: label(k), before: "", after: formatValue(v) }));
  return { title, fields };
}
