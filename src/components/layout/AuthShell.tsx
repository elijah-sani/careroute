import type { ReactNode } from "react";

import Link from "next/link";

import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export function AuthShell({
  title,
  description,
  children,
  footer,
  className,
  containerClassName,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  containerClassName?: string;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(19,129,93,0.12),_transparent_34%),radial-gradient(circle_at_bottom_right,_rgba(111,169,192,0.12),_transparent_30%)]" />
      <div className={cn("relative z-10 w-full max-w-md", containerClassName)}>
        <div className="mb-6 text-center">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary text-base font-bold text-white shadow-sm">
              CR
            </span>
            <div className="text-left">
              <p className="text-lg font-semibold tracking-tight text-foreground">
                CareRoute
              </p>
              <p className="text-sm text-muted-foreground">
                Right care. Right place. Right time.
              </p>
            </div>
          </Link>
        </div>

        <Card className={cn("p-6 sm:p-8", className)}>
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-sm leading-6 text-muted-foreground">{description}</p>
          </div>
          <div className="cr-auth-fields mt-6">{children}</div>
          {footer ? <div className="mt-6">{footer}</div> : null}
        </Card>
      </div>
    </main>
  );
}
