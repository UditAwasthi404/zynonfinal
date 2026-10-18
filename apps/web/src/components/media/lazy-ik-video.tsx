"use client";

import { lazy } from "react";

/**
 * The ImageKit player (Video.js + HLS) is ~250 KB gzipped. It is split into
 * its own chunk and fetched only when a video actually renders, so routes
 * (and Link prefetches) that show no video never download it. Refs forward
 * through React.lazy.
 */
export const LazyIkVideo = lazy(() =>
  import("@/components/media/ik-video-player").then((m) => ({ default: m.IkVideo })),
);
