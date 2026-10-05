import type { IconName } from "@/components/ui/icon";

// Primary navigation, in the order of the sponsor lifecycle (SDS 6.1).
export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  description: string;
  /** Key into the sidebar's counts, shown as a small badge when above zero. */
  count?: "review" | "users";
}

export const workspaceNav: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "dashboard", description: "What needs attention today across CAC and CDSA." },
  {
    href: "/discover",
    label: "Discover",
    icon: "search",
    description: "Submit a conference URL or recommend one, and review submissions.",
    count: "review",
  },
  { href: "/catalog", label: "Catalog", icon: "catalog", description: "Every conference and its yearly editions." },
  { href: "/plan", label: "Evaluate & Plan", icon: "plan", description: "Rate editions per center and estimate budgets." },
  { href: "/deadlines", label: "Deadlines", icon: "clock", description: "Upcoming deadlines and reminder windows." },
  { href: "/reports", label: "Reports", icon: "mail", description: "Director emails and CSV export." },
  { href: "/outcomes", label: "Outcomes", icon: "history", description: "What happened after attending, and follow-ups." },
];

export const configurationNav: NavItem[] = [
  { href: "/admin", label: "Admin", icon: "settings", description: "Users, lists and system status.", count: "users" },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav item a path belongs to, for the mobile top bar title. */
export function currentNavItem(pathname: string): NavItem | undefined {
  return [...workspaceNav, ...configurationNav].find((item) => isActive(pathname, item.href));
}
