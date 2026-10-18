"use client";

import { useEffect, useRef, useState } from "react";
import { Portal } from "@/components/ui/portal";

/**
 * Full-screen image preview. Shows the image at its natural size, scaled
 * down only when it's bigger than the viewport (never upscaled). If it was
 * scaled down, clicking toggles 1:1 zoom with scroll-to-pan.
 */
export function MediaLightbox({
  src,
  alt = "Media",
  onClose,
}: {
  src: string | null;
  alt?: string;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [canZoom, setCanZoom] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const [shownFor, setShownFor] = useState(src);

  // Reset per image without an effect.
  if (shownFor !== src) {
    setShownFor(src);
    setZoomed(false);
    setLoaded(false);
    setCanZoom(false);
  }

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [src, onClose]);

  if (!src) return null;

  function measure() {
    const img = imgRef.current;
    if (!img) return;
    setLoaded(true);
    // Scaled down to fit ⇒ worth offering 1:1.
    setCanZoom(
      img.naturalWidth > img.clientWidth + 1 ||
        img.naturalHeight > img.clientHeight + 1,
    );
  }

  return (
    <Portal>
      <div
        className={[
          "z-fade-in fixed inset-0 z-[200] bg-black/90",
          zoomed ? "overflow-auto" : "flex items-center justify-center p-4 sm:p-8",
        ].join(" ")}
        role="dialog"
        aria-modal="true"
        aria-label="Media preview"
        onClick={onClose}
      >
        <div className="fixed right-3 top-3 z-10 flex gap-2 sm:right-6 sm:top-6">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex h-10 items-center rounded-full bg-black/55 px-4 text-sm font-semibold text-white hover:bg-black/75"
          >
            Open original
          </a>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-2xl text-white hover:bg-black/75"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {!loaded ? (
          <span
            className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-white/30 border-t-white"
            aria-hidden
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          onLoad={measure}
          onClick={(e) => {
            e.stopPropagation();
            if (canZoom || zoomed) setZoomed((z) => !z);
          }}
          className={[
            "select-none transition-opacity duration-200",
            loaded ? "opacity-100" : "opacity-0",
            zoomed
              ? "m-auto block max-w-none cursor-zoom-out"
              : [
                  "h-auto max-h-[92dvh] w-auto max-w-full rounded-lg object-contain shadow-2xl",
                  canZoom ? "cursor-zoom-in" : "cursor-default",
                ].join(" "),
          ].join(" ")}
          draggable={false}
        />
      </div>
    </Portal>
  );
}
