import type { ComponentProps, ReactNode } from "react";

const control =
  "mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-zinc-50";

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

export type Option = { value: string; label: string };

export function Select({
  options,
  placeholder,
  ...props
}: ComponentProps<"select"> & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select className={control} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Checkboxes({
  name,
  options,
  defaultValues = [],
}: {
  name: string;
  options: readonly Option[];
  defaultValues?: string[];
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-sm font-normal">
          <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
