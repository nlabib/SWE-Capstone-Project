import { AccountMenu } from "@/components/shell/account-menu";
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

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-gold px-3 py-2 text-sm font-semibold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Sidebar showAdmin={isAdmin} counts={counts} account={<AccountMenu user={user} />} />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
    </div>
  );
}
