"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { configurationNav, isActive, workspaceNav, type NavItem } from "@/lib/nav";

function NavLinks({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                active
                  ? "bg-white/10 text-white shadow-[inset_3px_0_0_var(--color-gold)]"
                  : "text-zinc-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span aria-hidden className="w-4 text-center">
                {item.icon}
              </span>
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Sidebar({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <aside className="bg-ink text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:overflow-y-auto">
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:py-6">
        <Link href="/" className="flex items-center gap-3" onClick={close}>
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-gold text-sm font-black text-ink">
            KS
          </span>
          <span>
            <span className="block text-sm font-semibold leading-tight">CCSE Conference Intelligence</span>
            <span className="block text-xs text-zinc-400">Phase 1 POC</span>
          </span>
        </Link>
        <button
          type="button"
          className="rounded-md border border-white/20 px-3 py-1.5 text-sm lg:hidden"
          aria-expanded={open}
          aria-controls="primary-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <nav id="primary-nav" aria-label="Primary" className={`${open ? "block" : "hidden"} px-3 pb-6 lg:block`}>
        <p className="px-3 pb-1 pt-2 text-[10px] uppercase tracking-widest text-zinc-500">Workspace</p>
        <NavLinks items={workspaceNav} pathname={pathname} onNavigate={close} />
        {showAdmin && (
          <>
            <p className="px-3 pb-1 pt-5 text-[10px] uppercase tracking-widest text-zinc-500">Configuration</p>
            <NavLinks items={configurationNav} pathname={pathname} onNavigate={close} />
          </>
        )}
      </nav>
    </aside>
  );
}
