import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { cn } from "@/lib/utils";

export function PatientPage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main className={cn("cr-page px-4 py-5 [overflow-wrap:anywhere] sm:px-6", className)}>{children}</main>
  );
}

export function PatientTopBar({
  title,
  subtitle,
  backHref,
  trailing,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  trailing?: ReactNode;
}) {
  return (
    <header className="mx-auto flex w-full max-w-5xl flex-wrap items-start justify-between gap-3 py-2 sm:flex-nowrap">
      <div className="flex min-w-0 items-start gap-3">
        {backHref ? (
          <Link
            href={backHref}
            className="mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-cr-sand-deep bg-white text-cr-ink"
            aria-label="Go back"
          >
            <ChevronLeft className="size-4" />
          </Link>
        ) : null}
        <div className="min-w-0 space-y-1">
          <h1 className="font-cr-display text-[26px] font-medium tracking-[-0.02em] text-cr-ink">
            {title}
          </h1>
          {subtitle ? (
            <p className="max-w-2xl text-sm text-cr-ink-secondary">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </header>
  );
}

export function PatientSectionTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2 className={cn("font-cr-display text-[16px] font-medium text-cr-ink", className)}>
      {children}
    </h2>
  );
}

export function PatientCard({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("cr-card", className)} {...props}>
      {children}
    </div>
  );
}

export function PatientPill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-cr-sand-deep bg-white px-3 py-1 text-[11px] font-medium text-cr-ink-secondary",
        className,
      )}
    >
      {children}
    </span>
  );
}

type ButtonTone = "primary" | "secondary" | "ghost" | "coral";

export function patientButtonClass(tone: ButtonTone = "primary", fullWidth = false) {
  return cn(
    "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[14px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cr-teal/25",
    tone === "primary" &&
      "bg-cr-teal text-white hover:opacity-95",
    tone === "secondary" &&
      "border border-cr-sand-deep bg-white text-cr-ink hover:bg-cr-sand-light",
    tone === "ghost" &&
      "bg-transparent text-cr-ink-secondary hover:text-cr-ink",
    tone === "coral" &&
      "bg-cr-coral text-white hover:opacity-95",
    fullWidth && "w-full",
  );
}

export function patientInputClass(className?: string) {
  return cn(
    "min-h-11 w-full rounded-[16px] border border-cr-sand-deep bg-cr-sand-light px-4 text-[14px] text-cr-ink placeholder:text-cr-ink-muted focus:outline-none focus:ring-2 focus:ring-cr-teal/20",
    className,
  );
}

export function PatientButton({
  children,
  className,
  tone = "primary",
  fullWidth,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  fullWidth?: boolean;
}) {
  return (
    <button className={cn(patientButtonClass(tone, fullWidth), className)} {...props}>
      {children}
    </button>
  );
}

export function PatientLinkButton({
  href,
  children,
  className,
  tone = "primary",
  fullWidth,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  tone?: ButtonTone;
  fullWidth?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(patientButtonClass(tone, fullWidth), className)}
      style={tone === "primary" ? { color: "white" } : undefined}
    >
      {children}
    </Link>
  );
}

export function PatientMono({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("font-cr-mono text-[12px] font-medium text-cr-ink-muted", className)}>
      {children}
    </span>
  );
}

export function PatientEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <PatientCard className="p-5">
      <div className="space-y-2">
        <PatientSectionTitle>{title}</PatientSectionTitle>
        <p className="text-sm leading-6 text-cr-ink-secondary">{description}</p>
      </div>
      {action ? <div className="mt-4">{action}</div> : null}
    </PatientCard>
  );
}
