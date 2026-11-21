import { AccountMenu } from "@/components/shell/account-menu";
import { OpenOnHash } from "@/components/shell/open-on-hash";
import { QuickSearch, type QuickAction } from "@/components/shell/quick-search";
import { Sidebar, type NavCounts } from "@/components/shell/sidebar";
import { countPendingUsers } from "@/lib/admin/queries";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { countPendingSubmissions } from "@/lib/data";

// Shell for every signed-in screen: sidebar navigation and content.
// /login and /forbidden sit outside this route group so they render without it.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const isAdmin = can(user.role, "admin:manage");
  const canReview = can(user.role, "extraction:review");

  // Badges in the sidebar for work waiting on this person. A failed count
  // only hides the badge; it never breaks the page.
  const [review, users] = await Promise.all([
    canReview ? countPendingSubmissions().catch(() => 0) : 0,
    isAdmin ? countPendingUsers().catch(() => 0) : 0,
  ]);
  const counts: NavCounts = { review, users };

  // Shortcuts offered in Ctrl+K search, limited to what this role can do.
  const candidates: (QuickAction | false)[] = [
    can(user.role, "catalog:edit") && { label: "Add a conference", href: "/catalog/new", icon: "plus", keywords: "new create" },
    can(user.role, "conference:recommend") && { label: "Check a conference by its website", href: "/discover", icon: "globe", keywords: "url submit recommend" },
    canReview && { label: "Review submissions", href: "/discover#review", icon: "inbox", keywords: "queue approve" },
    can(user.role, "deadlines:edit") && { label: "Add a deadline", href: "/deadlines#add-deadline", icon: "clock", keywords: "new" },
    can(user.role, "participation:request") && { label: "Ask to attend a conference", href: "/participation#request", icon: "flag", keywords: "request travel" },
    can(user.role, "papers:submit") && { label: "Track a paper", href: "/papers#add", icon: "file", keywords: "add submission" },
    can(user.role, "outcomes:submit") && { label: "Report an outcome", href: "/outcomes#report", icon: "history", keywords: "after attending" },
    { label: "Match my abstract to conferences", href: "/catalog/match", icon: "sparkles", keywords: "paper recommend" },
    { label: "Download my calendar", href: "/deadlines#calendar", icon: "calendar", keywords: "ics outlook google" },
    isAdmin && { label: "System checks", href: "/admin/checks", icon: "checkCircle", keywords: "status health email ai" },
  ];
  const actions = candidates.filter((a): a is QuickAction => !!a);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-gold px-3 py-2 text-sm font-semibold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <OpenOnHash />
      <QuickSearch actions={actions} showAdmin={isAdmin} />
      <Sidebar showAdmin={isAdmin} counts={counts} account={<AccountMenu user={user} />} />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
    </div>
  );
}
