// Roles from the SDS (section 3, FR-24). The database stores these values in
// public.profiles.role.
export const ROLES = ["admin", "contributor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Program Coordinator / Administrator",
  contributor: "Faculty / Conference Contributor",
  viewer: "Read-only",
};

// What each role may do. Admins can do everything; contributors can only
// recommend conferences, submit URLs, outcome reports and follow-ups;
// viewers can only read.
export const PERMISSIONS = {
  "catalog:read": ["admin", "contributor", "viewer"],
  "catalog:edit": ["admin"],
  "conference:recommend": ["admin", "contributor"],
  "extraction:review": ["admin"],
  "planning:edit": ["admin"],
  "deadlines:edit": ["admin"],
  "reports:configure": ["admin"],
  "outcomes:submit": ["admin", "contributor"],
  "followups:submit": ["admin", "contributor"],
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
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
