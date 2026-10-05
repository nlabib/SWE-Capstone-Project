import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonVariant = "primary" | "secondary" | "gold" | "danger" | "ghost";
type Size = "md" | "sm" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "font-medium border-ink bg-ink text-white hover:bg-zinc-800",
  secondary: "font-medium border-line bg-white text-foreground hover:border-zinc-300 hover:bg-zinc-50",
  gold: "border-gold-dark bg-gold font-semibold text-ink hover:bg-gold-dark",
  danger: "font-medium border-red-200 bg-white text-red-700 hover:border-red-300 hover:bg-red-50",
  ghost: "font-medium border-transparent bg-transparent text-foreground hover:bg-zinc-100",
};

const sizes: Record<Size, string> = {
  md: "px-3.5 py-2 text-sm",
  sm: "px-2.5 py-1.5 text-xs",
  lg: "px-4 py-2.5 text-sm",
};

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

export function buttonClass(variant: ButtonVariant = "secondary", size: Size = "md", className = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
