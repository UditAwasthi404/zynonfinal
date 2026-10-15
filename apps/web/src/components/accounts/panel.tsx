import type { ReactNode } from "react";

export function Panel({
  title,
  description,
  children,
  actions,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)]">
      {(title || description || actions) && (
        <header className="flex items-start justify-between gap-4 border-b border-[var(--z-border)] px-5 py-4">
          <div>
            {title ? (
              <h2 className="text-lg font-semibold tracking-tight text-[var(--z-text)]">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--z-muted)]">
                {description}
              </p>
            ) : null}
          </div>
          {actions}
        </header>
      )}
      <div>{children}</div>
    </section>
  );
}
