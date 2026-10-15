import Link from "next/link";
import type { ReactNode } from "react";

export function SettingsRow({
  href,
  title,
  description,
  value,
  trailing,
}: {
  href?: string;
  title: string;
  description?: string;
  value?: ReactNode;
  trailing?: ReactNode;
}) {
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-[var(--z-text)]">
          {title}
        </div>
        {description ? (
          <p className="mt-0.5 text-sm text-[var(--z-muted)]">{description}</p>
        ) : null}
      </div>
      {value ? (
        <div className="shrink-0 text-sm text-[var(--z-muted)]">{value}</div>
      ) : null}
      {trailing ?? (
        <span className="shrink-0 text-[var(--z-muted)]" aria-hidden>
          ›
        </span>
      )}
    </>
  );

  const className =
    "flex w-full items-center gap-3 border-b border-[var(--z-border)] px-4 py-3.5 text-left transition-colors last:border-b-0 hover:bg-[var(--z-hover)]";

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}
