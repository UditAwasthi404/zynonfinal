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
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--z-muted)] transition-colors hover:text-[var(--z-text)] lg:hidden"
      >
        <span aria-hidden>←</span> Settings
      </Link>
      <header className="border-b border-[var(--z-border)] pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--z-text)]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--z-muted)]">
            {description}
          </p>
        ) : null}
      </header>
      <div className="mt-6 space-y-6">{children}</div>
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 px-0.5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-snug text-[var(--z-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]">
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
    <div className="flex items-start gap-4 border-b border-[var(--z-border)] px-4 py-4 last:border-b-0 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug text-[var(--z-text)]">
          {title}
        </p>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-[var(--z-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0 pt-0.5">{control}</div>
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
      className="group flex items-start gap-3 border-b border-[var(--z-border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--z-hover)] sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug text-[var(--z-text)]">
          {title}
        </p>
        {description ? (
          <p className="mt-0.5 text-sm leading-snug text-[var(--z-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      {value ? (
        <span className="mt-0.5 shrink-0 text-sm text-[var(--z-muted)]">
          {value}
        </span>
      ) : null}
      <span
        className="mt-0.5 shrink-0 text-[var(--z-muted)] transition-transform group-hover:translate-x-0.5"
        aria-hidden
      >
        ›
      </span>
    </Link>
  );
}

export function SettingsHint({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 py-3.5 text-sm leading-relaxed text-[var(--z-muted)]">
      {children}
    </div>
  );
}
