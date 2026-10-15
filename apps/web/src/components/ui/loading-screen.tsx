export function LoadingScreen({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-3 text-[var(--z-muted)]"
      role="status"
      aria-live="polite"
    >
      <span className="z-mark" aria-hidden>
        Z
      </span>
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
