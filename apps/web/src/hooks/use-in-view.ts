"use client";

import { useEffect, useState, type RefObject } from "react";

/** True while ≥ `threshold` of the element is visible (Instagram uses ~60%). */
export function useInView(
  ref: RefObject<Element | null>,
  threshold = 0.6,
  enabled = true,
) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[entries.length - 1];
        if (e) setInView(e.isIntersecting && e.intersectionRatio >= threshold);
      },
      { threshold: [0, threshold, 1] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      setInView(false);
    };
  }, [ref, threshold, enabled]);
  return enabled && inView;
}
