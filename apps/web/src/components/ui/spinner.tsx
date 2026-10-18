export function Spinner({
  size = "md",
  className = "",
  label = "Loading",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: string;
}) {
  const dim =
    size === "sm" ? "h-5 w-5 border-2" : size === "lg" ? "one-spinner-lg" : "";
  return (
    <span
      role="status"
      aria-label={label}
      className={["one-spinner", dim, className].filter(Boolean).join(" ")}
    />
  );
}

export function ProgressBar({ className = "" }: { className?: string }) {
  return (
    <div className={["one-progress", className].join(" ")} aria-hidden>
      <span />
    </div>
  );
}

export function PageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div
      className="flex min-h-[40dvh] flex-col items-center justify-center gap-4 z-fade"
      role="status"
      aria-label={label}
    >
      <Spinner size="lg" />
      <p className="text-sm text-[var(--z-muted)]">{label}</p>
    </div>
  );
}
