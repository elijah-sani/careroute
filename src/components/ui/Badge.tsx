import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type BadgeVariant = "primary" | "neutral" | "success" | "warning" | "danger";

const badgeClasses: Record<BadgeVariant, string> = {
  primary: "border-primary/10 bg-primary-soft text-primary-strong",
  neutral: "border-line bg-panel-alt text-muted-foreground",
  success: "border-accent/20 bg-accent-soft text-accent-strong",
  warning: "border-warning/20 bg-warning-soft text-warning-strong",
  danger: "border-danger/20 bg-danger-soft text-danger-strong",
};

export function Badge({
  className,
  children,
  variant = "neutral",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tracking-[0.02em]",
        badgeClasses[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
