import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type AlertVariant = "info" | "success" | "warning" | "danger";

const alertClasses: Record<AlertVariant, string> = {
  info: "border-sky-200 bg-sky-50 text-sky-900",
  success: "border-accent/20 bg-accent-soft text-accent-strong",
  warning: "border-warning/20 bg-warning-soft text-warning-strong",
  danger: "border-danger/20 bg-danger-soft text-danger-strong",
};

export function Alert({
  className,
  variant = "info",
  title,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn("rounded-3xl border px-4 py-4 text-sm", alertClasses[variant], className)}
      {...props}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={cn(title && "mt-1", "leading-6")}>{children}</div>
    </div>
  );
}
