import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export function Card({
  id,
  title,
  description,
  aside,
  children,
  className = "",
}: {
  id?: string;
  title?: ReactNode;
  /** One line under the title saying what the card is for. */
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-28 lg:scroll-mt-20 rounded-xl border border-line bg-white p-5 shadow-sm ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {aside && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 text-sm">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Small "View all →" style link for a card's aside. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
      {children}
      <Icon name="arrowRight" className="h-3.5 w-3.5" />
    </Link>
  );
}

export function Stat({
  label,
  value,
  note,
  icon,
  href,
  highlight = false,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  icon?: IconName;
  /** Makes the whole tile a link to where the number comes from. */
  href?: string;
  /** Draws attention when the number needs action. */
  highlight?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label}</p>
        {icon && (
          <span className={`grid h-8 w-8 place-items-center rounded-lg ${highlight ? "bg-gold/25 text-ink" : "bg-zinc-100 text-zinc-500"}`}>
            <Icon name={icon} />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </>
  );
  const cls = `block rounded-xl border bg-white p-5 shadow-sm ${highlight ? "border-gold-dark/60" : "border-line"}`;
  return href ? (
    <Link href={href} className={`${cls} transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

type NoticeTone = "info" | "warn" | "success" | "danger";

const noticeStyles: Record<NoticeTone, { box: string; icon: IconName }> = {
  info: { box: "border-blue-200 bg-blue-50 text-blue-900", icon: "info" },
  warn: { box: "border-amber-200 bg-amber-50 text-amber-900", icon: "alert" },
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: "checkCircle" },
  danger: { box: "border-red-200 bg-red-50 text-red-900", icon: "alert" },
};

export function Notice({ tone = "info", children }: { tone?: NoticeTone; children: ReactNode }) {
  const s = noticeStyles[tone];
  return (
    <div className={`flex gap-3 rounded-lg border px-4 py-3 text-sm ${s.box}`}>
      <Icon name={s.icon} className="mt-0.5 h-4 w-4" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Friendly placeholder for a list with nothing in it, with the next step. */
export function EmptyState({
  icon = "inbox",
  title,
  children,
  action,
  compact = false,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? "py-4" : "py-10"}`}>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-zinc-100 text-zinc-500">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
