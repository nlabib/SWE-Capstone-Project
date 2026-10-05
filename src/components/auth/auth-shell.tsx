import type { ReactNode } from "react";

const POINTS = [
  "One catalog of conferences, with every year kept as its own edition",
  "Deadline reminders and recurring director reports",
  "Side-by-side CAC and CDSA evaluation, budgets and outcomes",
];

// Two-panel frame for sign-in, sign-up and account status pages.
export function AuthShell({ title, description, children, footer }: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <div aria-hidden className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gold/10" />
        <div aria-hidden className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-gold/5" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-gold text-sm font-black text-ink">KS</span>
          <span className="leading-tight">
            <span className="block font-semibold">CCSE Conferences</span>
            <span className="block text-sm text-zinc-400">Intelligence &amp; Planning</span>
          </span>
        </div>
        <div className="relative">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Find the right conferences, plan for them, and never miss a deadline.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-zinc-500">College of Computing and Software Engineering · Kennesaw State University</p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-gold text-sm font-black text-ink">KS</span>
            <span className="leading-tight">
              <span className="block font-semibold text-ink">CCSE Conferences</span>
              <span className="block text-sm text-muted">Intelligence &amp; Planning</span>
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-5 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
