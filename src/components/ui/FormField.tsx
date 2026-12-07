import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function FormField({
  label,
  description,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  description?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block space-y-2", className)} htmlFor={htmlFor}>
      <div className="space-y-1">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        {description ? (
          <p className="text-xs leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
      {error ? <p className="text-sm text-danger-strong">{error}</p> : null}
    </label>
  );
}
