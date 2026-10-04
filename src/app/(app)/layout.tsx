import { AccountMenu } from "@/components/shell/account-menu";
import { DemoBanner } from "@/components/shell/demo-banner";
import { Sidebar } from "@/components/shell/sidebar";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

// Shell for every signed-in screen: sidebar navigation, top bar and content.
// /login and /forbidden sit outside this route group so they render without it.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar showAdmin={can(user.role, "admin:manage")} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <header className="flex h-14 items-center justify-end gap-3 border-b border-line bg-background/95 px-4 sm:px-8">
          <AccountMenu user={user} />
        </header>
        <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
