// Primary navigation, in the order of the sponsor lifecycle (SDS 6.1).
export interface NavItem {
  href: string;
  label: string;
  icon: string;
  description: string;
}

export const workspaceNav: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "▦", description: "Decision-relevant conference intelligence for CAC and CDSA." },
  { href: "/discover", label: "Discover & Monitor", icon: "⌕", description: "Check a known conference, search by theme, or recommend one." },
  { href: "/catalog", label: "Conference Catalog", icon: "▤", description: "Conference identities and their yearly editions." },
  { href: "/plan", label: "Evaluate & Plan", icon: "✓", description: "Center-specific evaluation, planning status and budget estimates." },
  { href: "/deadlines", label: "Deadlines & Alerts", icon: "◷", description: "Deadline records and reminder windows across editions." },
  { href: "/reports", label: "Director Reports", icon: "✉", description: "Recurring director emails with CSV, and manual CSV export." },
  { href: "/outcomes", label: "Outcomes & History", icon: "↻", description: "Outcome reports, follow-up actions and prior-edition history." },
];

export const configurationNav: NavItem[] = [
  { href: "/admin", label: "Admin", icon: "⚙", description: "Roles, vocabularies, alert thresholds and system status." },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
