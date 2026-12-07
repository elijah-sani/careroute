import type { ReactNode } from "react";

import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-8 text-center", className)}>
      <div className="mx-auto flex max-w-md flex-col items-center gap-4">
        {icon ? (
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
            {icon}
          </div>
        ) : null}
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-foreground">{title}</h2>
          <p className="text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </Card>
  );
}
