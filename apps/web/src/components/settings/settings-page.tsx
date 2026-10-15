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
        className="mb-5 inline-flex text-sm font-medium text-[var(--z-muted)] transition-colors hover:text-[var(--z-text)] lg:hidden"
      >
        ← Settings
      </Link>
      <h1 className="z-page-title">{title}</h1>
      {description ? <p className="z-page-sub">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]">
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
    <div className="flex items-start gap-4 border-b border-[var(--z-border)] px-4 py-4 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{title}</p>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-[var(--z-muted)]">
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
      className="flex items-center gap-3 border-b border-[var(--z-border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--z-hover)]"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{title}</p>
        {description ? (
          <p className="mt-0.5 text-sm text-[var(--z-muted)]">{description}</p>
        ) : null}
      </div>
      {value ? (
        <span className="shrink-0 text-sm text-[var(--z-muted)]">{value}</span>
      ) : null}
      <span className="text-[var(--z-muted)]" aria-hidden>
        ›
      </span>
    </Link>
  );
}
