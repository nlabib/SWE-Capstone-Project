"use client";

import type { MouseEvent } from "react";

export type Section = { id: string; label: string };

// Sticky row of jump links for long pages. Jumping to a closed Disclosure
// opens it, so the link lands on the form rather than a folded header.
export function SectionNav({ sections, label = "On this page" }: { sections: Section[]; label?: string }) {
  function open(e: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (target instanceof HTMLDetailsElement) target.open = true;
    if (!target) e.preventDefault();
  }

  return (
    <nav
      aria-label={label}
      className="sticky top-14 z-20 -mx-4 mb-4 border-b border-line bg-background/90 px-4 py-2 backdrop-blur sm:-mx-8 sm:px-8 lg:top-0"
    >
      <ul className="flex gap-1 overflow-x-auto text-sm whitespace-nowrap [scrollbar-width:none]">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              onClick={(e) => open(e, s.id)}
              className="block rounded-md px-3 py-1.5 font-medium text-muted hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
