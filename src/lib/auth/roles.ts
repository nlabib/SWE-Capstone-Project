// Roles from the SDS (v3 section 4.1, FR-24): the six roles in the sponsor's
// business justification, plus read-only. The database stores these values
// in public.profiles.role, and RLS enforces the same split.
export const ROLES = ["admin", "research_office", "coordinator", "finance", "supervisor", "contributor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "System Administrator / Program Coordinator",
  research_office: "College Research Office",
  coordinator: "Department Coordinator",
  finance: "Finance Officer",
  supervisor: "Research Supervisor",
  contributor: "Student or Faculty Member",
  viewer: "Read-only",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Users, permissions and system configuration. Can do everything.",
  research_office: "Verifies conferences, monitors research performance, prepares reports.",
  coordinator: "Manages departmental conference records and approves participation.",
  finance: "Reviews budgets, actual expenses, reimbursements and funding limits.",
  supervisor: "Reviews participation requests and recommends conferences.",
  contributor: "Searches conferences, requests participation, tracks papers.",
  viewer: "Reads everything, changes nothing.",
};

const MEMBERS = ["admin", "research_office", "coordinator", "finance", "supervisor", "contributor"] as const;
const RECORDS = ["admin", "research_office", "coordinator"] as const;

// What each role may do. Mirrors the private.can_* helpers in the database.
export const PERMISSIONS = {
  "catalog:read": ROLES,
  "catalog:edit": RECORDS,
  "conference:recommend": MEMBERS,
  "extraction:review": RECORDS,
  "quality:verify": ["admin", "research_office"],
  "planning:edit": ["admin", "coordinator", "finance"],
  "evaluation:edit": ["admin", "coordinator", "research_office", "supervisor"],
  "funding:manage": ["admin", "coordinator", "finance"],
  "deadlines:edit": RECORDS,
  "papers:submit": MEMBERS,
  "papers:manage": RECORDS,
  "participation:request": MEMBERS,
  "participation:approve": ["admin", "coordinator"],
  "joint:manage": RECORDS,
  "reports:configure": ["admin"],
  "outcomes:submit": MEMBERS,
  "followups:submit": MEMBERS,
  "admin:manage": ["admin"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

// Only allow redirects to paths on this site, so ?next= can't send users
// somewhere else after sign-in.
export function safeNextPath(next: unknown, fallback = "/"): string {
  if (typeof next !== "string") return fallback;
  // Browsers drop tabs and newlines and treat "\\" as "/", so "/\t/evil" or
  // "/\\evil" would leave the site. Refuse control characters and backslashes.
  if (!next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(next)) {
    return fallback;
  }
  return next;
}
