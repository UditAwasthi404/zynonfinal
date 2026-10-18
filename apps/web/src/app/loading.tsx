export default function RootLoading() {
  return (
    <div className="min-h-dvh" aria-busy="true" aria-label="Loading">
      <div className="h-0.5 w-full overflow-hidden bg-[var(--z-surface-soft)]">
        <div className="h-full w-1/3 animate-pulse bg-[var(--z-accent)]" />
      </div>
      <div className="mx-auto max-w-lg space-y-4 px-6 pt-10">
        <div className="z-skeleton h-10 w-40" />
        <div className="z-skeleton h-56 w-full" />
        <div className="z-skeleton h-4 w-3/4" />
        <div className="z-skeleton h-4 w-1/2" />
      </div>
    </div>
  );
}