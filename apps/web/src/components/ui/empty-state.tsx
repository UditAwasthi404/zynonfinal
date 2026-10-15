import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="z-empty z-enter">
      {icon ? <div className="z-empty-icon" aria-hidden>{icon}</div> : null}
      <h2 className="z-empty-title">{title}</h2>
      {description ? <p className="z-empty-sub">{description}</p> : null}
      {action ? <div className="z-empty-action">{action}</div> : null}
    </div>
  );
}
