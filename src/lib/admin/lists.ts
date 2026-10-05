// Editable lookup lists on the Admin > Lists screen. Pure config so the
// screen, the server actions and the tests agree on what can be edited.

export const LOOKUP_LISTS = {
  themes: { table: "themes", title: "Themes", key: "id" },
  planning_statuses: { table: "planning_statuses", title: "Planning Statuses", key: "code" },
  deadline_types: { table: "deadline_types", title: "Deadline Types", key: "code" },
} as const;

export type LookupListName = keyof typeof LOOKUP_LISTS;

export function isLookupList(value: unknown): value is LookupListName {
  return typeof value === "string" && Object.hasOwn(LOOKUP_LISTS, value);
}

/** Stable code for a new status or type, e.g. "Abstract due" -> "abstract_due". */
export function codeFromLabel(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export const MIN_PASSWORD_LENGTH = 8;

/** Why a new password is unacceptable, or null when it's fine. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}
