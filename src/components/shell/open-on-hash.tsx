"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// "Add" forms live in collapsed <details> cards (Disclosure). When a link
// jumps to one, such as "Add edition" → #add-edition, open it so the person
// lands on the form instead of a closed card.
export function openHashTarget() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (!id) return;
  const el = document.getElementById(id);
  const details = el instanceof HTMLDetailsElement ? el : el?.closest("details");
  if (details && !details.open) {
    details.open = true;
    el?.scrollIntoView({ block: "start" });
  }
}

export function OpenOnHash() {
  const pathname = usePathname();

  useEffect(() => {
    // After a page loads or a client-side navigation lands.
    const t = window.setTimeout(openHashTarget, 0);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    // Same-page links don't always fire hashchange (Next.js uses pushState),
    // so also check right after any in-page link is clicked.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']");
      if (a) window.setTimeout(openHashTarget, 50);
    };
    window.addEventListener("hashchange", openHashTarget);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", openHashTarget);
      document.removeEventListener("click", onClick);
    };
  }, []);

  return null;
}
