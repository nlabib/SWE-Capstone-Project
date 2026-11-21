"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { QuickSearchButton } from "@/components/shell/quick-search";
import { Icon } from "@/components/ui/icon";
import { configurationNav, currentNavItem, isActive, workspaceNav, type NavItem } from "@/lib/nav";

export type NavCounts = Partial<Record<NonNullable<NavItem["count"]>, number>>;

function NavLinks({ items, pathname, counts }: { items: NavItem[]; pathname: string; counts: NavCounts }) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const count = item.count ? (counts[item.count] ?? 0) : 0;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              title={item.description}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                active
                  ? "bg-white/10 font-medium text-white shadow-[inset_3px_0_0_var(--color-gold)]"
                  : "text-zinc-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon name={item.icon} className={`h-[18px] w-[18px] ${active ? "text-gold" : "text-zinc-400 group-hover:text-zinc-200"}`} />
              <span className="flex-1">{item.label}</span>
              {count > 0 && (
                <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold leading-none text-ink">
                  {count}
                  <span className="sr-only"> waiting</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold text-sm font-black text-ink">KS</span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-white">CCSE Conferences</span>
        <span className="block text-xs text-zinc-400">Intelligence &amp; Planning</span>
      </span>
    </Link>
  );
}

// Dark sidebar on desktop; on small screens a top bar with a slide-in drawer.
// `account` is rendered on the server (it holds the sign-out form).
export function Sidebar({
  showAdmin,
  counts,
  account,
}: {
  showAdmin: boolean;
  counts: NavCounts;
  account: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const current = currentNavItem(pathname);

  // Close the drawer after navigating.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const nav = (
    <nav aria-label="Primary" className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
      <div>
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">Workspace</p>
        <NavLinks items={workspaceNav} pathname={pathname} counts={counts} />
      </div>
      {showAdmin && (
        <div>
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">Configuration</p>
          <NavLinks items={configurationNav} pathname={pathname} counts={counts} />
        </div>
      )}
    </nav>
  );

  return (
    <>
      {/* Small screens: sticky top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-ink px-4 text-white lg:hidden">
        <button
          type="button"
          className="-ml-1 rounded-md p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold"
          aria-expanded={open}
          aria-controls="app-drawer"
          onClick={() => setOpen(true)}
        >
          <Icon name="menu" className="h-5 w-5" />
          <span className="sr-only">Open menu</span>
        </button>
        <span className="truncate text-sm font-semibold">{current?.label ?? "CCSE Conferences"}</span>
        <QuickSearchButton variant="topbar" />
      </div>

      {/* Drawer backdrop */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />

      {/* On desktop this column keeps the dark background full height while the
          sidebar itself stays pinned to the viewport. */}
      <div className="contents lg:block lg:w-64 lg:shrink-0 lg:bg-ink">
        <aside
          id="app-drawer"
          className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-ink transition-transform duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:visible lg:translate-x-0 ${
            open ? "visible translate-x-0" : "invisible -translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-5 py-5">
            <Brand />
            <button
              type="button"
              className="rounded-md p-2 text-zinc-300 hover:bg-white/10 hover:text-white lg:hidden"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" className="h-5 w-5" />
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <div className="px-3 pb-3">
            <QuickSearchButton />
          </div>
          {nav}
          <div className="border-t border-white/10 p-3">{account}</div>
        </aside>
      </div>
    </>
  );
}
