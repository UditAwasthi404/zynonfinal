import { Spinner } from "./spinner";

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
    <div className="z-moment !animate-none" aria-hidden>
      <div className="flex items-center gap-3 px-5 py-4">
        <Skeleton className="h-10 w-10 !rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      </div>
      <Skeleton className="mx-[10px] aspect-[4/5] !w-[calc(100%-20px)] !rounded-[20px]" />
      <div className="space-y-2.5 px-5 py-4">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3.5 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-3 gap-1.5 p-3 z-stagger"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: count }, (_, i) => (
        <Skeleton
          key={i}
          className="aspect-square !rounded-[var(--z-radius-sm)]"
        />
      ))}
    </div>
  );
}

export function UserRowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-1 px-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-[16px] px-3 py-3">
          <Skeleton className="h-12 w-12 !rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-2.5 w-20" />
          </div>
          <Skeleton className="h-9 w-20 !rounded-[14px]" />
        </div>
      ))}
    </div>
  );
}

export function ReelSkeleton() {
  return (
    <div
      className="relative flex h-full min-h-[70dvh] w-full items-center justify-center overflow-hidden rounded-[var(--z-radius-lg)] bg-black"
      aria-busy="true"
      aria-label="Loading reel"
    >
      <Skeleton className="absolute inset-0 !rounded-none opacity-25" />
      <Spinner size="lg" className="relative z-10 border-white/20 !border-t-white" />
    </div>
  );
}

export function MessageRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label="Loading messages">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="h-14 w-14 !rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-2.5 w-48 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FeedLoadingBlock() {
  return (
    <div className="space-y-3 z-stagger" aria-busy="true" aria-label="Loading feed">
      <PostSkeleton />
      <PostSkeleton />
      <PostSkeleton />
    </div>
  );
}

/** Profile header + grid placeholder (route fallback and first load). */
export function ProfileSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[935px] px-4 pt-6" aria-busy="true" aria-label="Loading profile">
      <div className="flex items-center gap-6 md:gap-12 md:px-8">
        <Skeleton className="h-20 w-20 shrink-0 !rounded-full md:h-36 md:w-36" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-5 w-40" />
          <div className="flex gap-6">
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
      </div>
      <div className="mt-6 flex gap-2">
        <Skeleton className="h-9 flex-1 !rounded-[10px]" />
        <Skeleton className="h-9 flex-1 !rounded-[10px]" />
      </div>
      <div className="mt-6 grid grid-cols-3 gap-1">
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} className="aspect-square w-full !rounded-none" />
        ))}
      </div>
    </div>
  );
}

/** Activity row: avatar, two text lines, trailing thumbnail. */
export function NotificationRowSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label="Loading activity">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="h-11 w-11 shrink-0 !rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-2.5 w-1/3" />
          </div>
          <Skeleton className="h-11 w-11 shrink-0 !rounded-[6px]" />
        </div>
      ))}
    </div>
  );
}

/** Settings page rows: label + description on the left, a toggle on the right. */
export function SettingsRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label="Loading settings">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-2.5 w-3/4" />
          </div>
          <Skeleton className="h-6 w-11 shrink-0 !rounded-full" />
        </div>
      ))}
    </div>
  );
}
