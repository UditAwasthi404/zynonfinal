import { ZynonMark } from "@/components/ui/zynon-mark";

export function LoadingScreen({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 text-[var(--z-muted)]"
      role="status"
      aria-live="polite"
    >
      <ZynonMark className="h-12 w-12 text-[var(--z-text)]" aria-hidden />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
