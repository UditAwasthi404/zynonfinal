import type { CollectionCover as Cover } from "@/lib/types";
import { isVideoMedia } from "@/lib/media-kind";

/** 2×2 mosaic of a collection's latest saves (Instagram-style cover). */
export function CollectionCover({ covers, className = "" }: { covers?: Cover[]; className?: string }) {
  const tiles = (covers ?? []).slice(0, 4);
  return (
    <div
      className={[
        "grid aspect-square w-full grid-cols-2 grid-rows-2 gap-px overflow-hidden rounded-xl bg-[var(--z-surface-soft)]",
        className,
      ].join(" ")}
    >
      {tiles.length === 0 ? (
        <div className="col-span-2 row-span-2 flex items-center justify-center text-[var(--z-muted)]">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
            <path d="M6 4h12v16l-6-4-6 4z" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        tiles.map((t, i) => {
          const span =
            tiles.length === 1 ? "col-span-2 row-span-2" : tiles.length === 2 ? "row-span-2" : tiles.length === 3 && i === 0 ? "row-span-2" : "";
          return isVideoMedia(t.mediaType, t.url) ? (
            <video key={i} src={t.url} muted playsInline preload="metadata" className={`h-full w-full object-cover ${span}`} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={t.url} alt="" loading="lazy" className={`h-full w-full object-cover ${span}`} />
          );
        })
      )}
    </div>
  );
}
