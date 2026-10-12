import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

// A card whose body opens on click. Used for "add" forms so each page leads
// with its data, and the form is one click away. Works without JavaScript.
export function Disclosure({
  id,
  title,
  description,
  icon = "plus",
  defaultOpen = false,
  children,
  className = "",
}: {
  id?: string;
  title: string;
  description?: string;
  icon?: IconName;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details
      id={id}
      open={defaultOpen}
      className={`group min-w-0 scroll-mt-28 lg:scroll-mt-20 rounded-xl border border-line bg-white shadow-sm open:shadow ${className}`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-4 select-none hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold/25 text-ink">
          <Icon name={icon} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-ink">{title}</span>
          {description && <span className="block text-sm text-muted">{description}</span>}
        </span>
        <Icon name="chevronDown" className="h-5 w-5 text-zinc-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line px-5 pt-4 pb-5">{children}</div>
    </details>
  );
}
