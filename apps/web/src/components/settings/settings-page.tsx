import type { ReactNode } from "react";
import Link from "next/link";

export function SettingsPage({
  title,
  description,
  children,
  backHref = "/settings",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  backHref?: string;
}) {
  return (
    <div className="mx-auto max-w-xl">
      <Link
        href={backHref}
        className="mb-4 inline-flex text-sm font-semibold text-[var(--ig-blue)] hover:opacity-80"
      >
        ← Settings
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {description ? (
        <p className="mt-2 text-sm leading-relaxed text-[var(--ig-muted)]">
          {description}
        </p>
      ) : null}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--ig-border)] bg-white">
      {children}
    </div>
  );
}

export function SettingsRowToggle({
  title,
  description,
  control,
}: {
  title: string;
  description?: string;
  control: ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 border-b border-[var(--ig-border)] px-4 py-4 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{title}</p>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-[var(--ig-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="pt-0.5">{control}</div>
    </div>
  );
}

export function SettingsLinkRow({
  href,
  title,
  description,
  value,
}: {
  href: string;
  title: string;
  description?: string;
  value?: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 border-b border-[var(--ig-border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--ig-row-hover)]"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{title}</p>
        {description ? (
          <p className="mt-0.5 text-sm text-[var(--ig-muted)]">{description}</p>
        ) : null}
      </div>
      {value ? (
        <span className="shrink-0 text-sm text-[var(--ig-muted)]">{value}</span>
      ) : null}
      <span className="text-[var(--ig-muted)]" aria-hidden>
        ›
      </span>
    </Link>
  );
}
