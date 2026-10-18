import { ProgressBar, Spinner } from "@/components/ui/spinner";

export default function RootLoading() {
  return (
    <div className="min-h-dvh" aria-busy="true" aria-label="Loading">
      <ProgressBar />
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4">
        <Spinner size="lg" />
        <p className="text-sm text-[var(--z-muted)]">Just a moment…</p>
      </div>
    </div>
  );
}
