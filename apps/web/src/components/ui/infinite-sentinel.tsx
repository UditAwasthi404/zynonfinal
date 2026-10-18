"use client";

import { useEffect, useRef } from "react";
import { Spinner } from "./spinner";

/**
 * Invisible row at the end of a list: calls `onMore` as it nears the
 * viewport (infinite scroll, no "Load more" button). Shows a small spinner
 * while the next page is in flight.
 */
export function InfiniteSentinel({
  onMore,
  busy,
  enabled = true,
  rootMargin = "600px 0px",
}: {
  onMore: () => void;
  busy?: boolean;
  enabled?: boolean;
  rootMargin?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onMore);
  useEffect(() => {
    cb.current = onMore;
  }, [onMore]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || busy) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) cb.current();
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, busy, rootMargin]);

  if (!enabled) return null;
  return (
    <div ref={ref} className="flex h-14 items-center justify-center" aria-hidden={!busy}>
      {busy ? <Spinner size="sm" /> : null}
    </div>
  );
}
