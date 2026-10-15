"use client";

import { useEffect, useState } from "react";
import { cachePeek } from "@/lib/query-cache";

/**
 * Read localStorage cache after mount only (avoids Next.js prerender
 * blocking on Date.now() / localStorage during SSR).
 */
export function useCacheWarm<T>(key: string | null): {
  warm: T | undefined;
  ready: boolean;
} {
  const [warm, setWarm] = useState<T | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!key) {
      setWarm(undefined);
      setReady(true);
      return;
    }
    setWarm(cachePeek<T>(key));
    setReady(true);
  }, [key]);

  return { warm, ready };
}
