import type { ComponentProps, ReactNode } from "react";

const controlBase =
  "block rounded-lg border font-normal shadow-xs transition-colors focus:outline-none focus:ring-3 disabled:cursor-not-allowed";
const skins = {
  light:
    "border-zinc-300 bg-white text-ink placeholder:text-zinc-400 hover:border-zinc-400 focus:border-blue-600 focus:ring-blue-600/15 disabled:bg-zinc-50 disabled:text-zinc-500",
  /** For controls on the dark (ink) hero panels. */
  dark: "border-white/20 bg-white/10 text-white placeholder:text-zinc-400 hover:border-white/40 focus:border-gold focus:ring-gold/30",
};
const sizes = { md: "px-3 py-2 text-sm", sm: "px-2 py-1 text-xs", lg: "px-3 py-2.5 text-sm" };

type ControlStyle = { skin?: keyof typeof skins; controlSize?: keyof typeof sizes };

export function controlClass({ skin = "light", controlSize = "md" }: ControlStyle = {}, className = "") {
  // Full width unless the caller sets a width (w-36, sm:w-40...). Both in one
  // class list would conflict, and Tailwind's order, not ours, picks the winner.
  const width = /(^|\s|:)w-/.test(className) ? "" : "w-full";
  return `${controlBase} ${width} ${skins[skin]} ${sizes[controlSize]} ${className}`.trim();
}

export function Field({
  label,
  hint,
  required = false,
  className = "",
  children,
}: {
  label: string;
  hint?: ReactNode;
  /** Shows a "Required" marker; still set `required` on the control itself. */
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-zinc-800 ${className}`}>
      <span className="flex items-baseline gap-1">
        {label}
        {required && (
          <span className="text-red-600" aria-hidden title="Required">
            *
          </span>
        )}
      </span>
      {children}
      {hint && <span className="-mt-0.5 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function Input({ className = "", skin, controlSize, ...props }: ComponentProps<"input"> & ControlStyle) {
  return <input className={controlClass({ skin, controlSize }, className)} {...props} />;
}

export function Textarea({ className = "", skin, controlSize, ...props }: ComponentProps<"textarea"> & ControlStyle) {
  return <textarea rows={3} className={controlClass({ skin, controlSize }, className)} {...props} />;
}

export type Option = { value: string; label: string };

export function Select({
  options,
  placeholder,
  className = "",
  skin,
  controlSize,
  ...props
}: ComponentProps<"select"> & ControlStyle & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select className={controlClass({ skin, controlSize }, `pr-8 ${className}`)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A checkbox with its label, styled to match the other controls. */
export function Checkbox({ label, hint, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm font-normal text-ink">
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-ink" {...props} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

/** A choice group laid out as tappable chips. */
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
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-normal text-ink transition-colors hover:border-zinc-400 has-[input:checked]:border-ink has-[input:checked]:bg-zinc-50 has-focus-visible:ring-3 has-focus-visible:ring-blue-600/20"
        >
          <input
            type="checkbox"
            name={name}
            value={o.value}
            defaultChecked={defaultValues.includes(o.value)}
            className="h-4 w-4 accent-ink"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Groups related fields under a small heading inside a long form. */
export function FormSection({
  title,
  description,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <fieldset className={`col-span-full min-w-0 [fieldset+&]:border-t [fieldset+&]:border-line [fieldset+&]:pt-5 ${className}`}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-3">
        <p aria-hidden className="text-sm font-semibold text-ink">
          {title}
        </p>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}
