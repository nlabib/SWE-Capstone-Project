import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "gold";

const variants: Record<Variant, string> = {
  primary: "border-ink bg-ink text-white hover:bg-zinc-800",
  secondary: "border-line bg-white text-foreground hover:bg-zinc-50",
  gold: "border-gold-dark bg-gold font-semibold text-ink hover:brightness-95",
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

export function Button({ variant = "secondary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}
