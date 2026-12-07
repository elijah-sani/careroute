import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-primary bg-primary text-primary-foreground shadow-sm hover:bg-[color:var(--color-primary-strong)]",
  secondary:
    "border border-line bg-panel text-foreground shadow-sm hover:border-line-strong hover:bg-white",
  ghost:
    "border border-transparent bg-transparent text-foreground hover:bg-panel-alt",
  danger:
    "border border-danger/20 bg-danger text-white shadow-sm hover:bg-[color:var(--color-danger-strong)]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-10 rounded-2xl px-4 text-sm",
  md: "min-h-11 rounded-2xl px-4 text-sm",
  lg: "min-h-12 rounded-3xl px-5 text-sm",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}) {
  return cn(
    "inline-flex items-center justify-center gap-2 font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-soft disabled:cursor-not-allowed disabled:opacity-60",
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && "w-full",
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  fullWidth = false,
  leading,
  trailing,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {leading}
      <span>{children}</span>
      {trailing}
    </button>
  );
}
