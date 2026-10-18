type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={["z-skeleton", className].filter(Boolean).join(" ")}
      aria-hidden
    />
  );
}

export function PostSkeleton() {
  return (
    <div className="z-moment !pl-0" aria-hidden>
      <div className="flex items-center gap-3 px-4 py-3">
        <Skeleton className="h-10 w-10 !rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
      <Skeleton className="mx-0 h-64 !rounded-none" />
      <div className="space-y-2 px-4 py-4">
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-3 gap-1 sm:gap-2"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="aspect-square !rounded-[var(--z-radius-sm)]" />
      ))}
    </div>
  );
}

export function UserRowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2.5">
          <Skeleton className="h-10 w-10 !rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-2.5 w-20" />
          </div>
          <Skeleton className="h-8 w-20 !rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ReelSkeleton() {
  return (
    <div
      className="relative h-full min-h-[70dvh] w-full overflow-hidden bg-black"
      aria-busy="true"
      aria-label="Loading reel"
    >
      <Skeleton className="absolute inset-0 !rounded-none opacity-40" />
      <div className="absolute bottom-24 left-4 space-y-2">
        <Skeleton className="h-3 w-28 bg-white/20" />
        <Skeleton className="h-3 w-48 bg-white/20" />
      </div>
    </div>
  );
}

export function MessageRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label="Loading messages">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="h-12 w-12 !rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-2.5 w-48 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
