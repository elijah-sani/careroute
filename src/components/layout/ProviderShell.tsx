import type { ReactNode } from "react";

import Link from "next/link";

import { cn } from "@/lib/utils";

export function ProviderShell({
  title = "CareRoute Provider",
  subtitle = "Provider operations",
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main className="min-h-screen">
      <header className="border-b border-line/70 bg-panel/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 sm:px-6">
          <Link href="/provider/dashboard" className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-white shadow-sm">
              CR
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </Link>
          <nav aria-label="Provider" className="flex flex-wrap gap-x-4 text-sm font-medium [&>a]:inline-flex [&>a]:min-h-10 [&>a]:items-center"><Link href="/provider/dashboard">Dashboard</Link><Link href="/provider/history">History</Link><Link href="/provider/profile">Profile</Link></nav>
        </div>
      </header>
      <div className={cn("mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8", className)}>
        {children}
      </div>
    </main>
  );
}
