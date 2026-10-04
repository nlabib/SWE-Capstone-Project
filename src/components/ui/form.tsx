import type { ComponentProps, ReactNode } from "react";

const control =
  "mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-zinc-50";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {children}
      {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input className={control} {...props} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea rows={3} className={control} {...props} />;
}

export function Select({ options, ...props }: ComponentProps<"select"> & { options: readonly string[] }) {
  return (
    <select className={control} {...props}>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
