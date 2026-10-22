"use client";

import { friendlyError } from "@/lib/api";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cacheInvalidate,
  cachePeek,
  cacheSet,
  cacheSubscribe,
  cachedQuery,
} from "@/lib/query-cache";

export function useCachedQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  opts?: {
    ttlMs?: number;
    enabled?: boolean;
    persist?: boolean;
  },
) {
  const ttlMs = opts?.ttlMs ?? 60_000;
  const enabled = opts?.enabled !== false && Boolean(key);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);

  const reload = useCallback(
    async (force = false) => {
      if (!key || !enabled) return;
      if (force) cacheInvalidate(key);
      const warm = cachePeek<T>(key);
      if (warm !== undefined) {
        setData(warm);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const next = await cachedQuery(key, () => fetcherRef.current(), {
          ttlMs,
          staleWhileRevalidate: !force,
          persist: opts?.persist,
        });
        setData(next);
      } catch (err) {
        setError(friendlyError(err, "Couldn't load this. Please try again."));
      } finally {
        setLoading(false);
      }
    },
    [key, enabled, ttlMs, opts?.persist],
  );

  useEffect(() => {
    if (!key || !enabled) return;
    void reload(false);
    return cacheSubscribe((changed) => {
      if (changed === key || key.startsWith(changed)) {
        const peeked = cachePeek<T>(key);
        if (peeked !== undefined) setData(peeked);
      }
    });
  }, [key, enabled, reload]);

  const mutate = useCallback(
    (next: T | ((prev: T | undefined) => T)) => {
      if (!key) return;
      setData((prev) => {
        const value =
          typeof next === "function"
            ? (next as (p: T | undefined) => T)(prev)
            : next;
        cacheSet(key, value, ttlMs, { persist: opts?.persist });
        return value;
      });
    },
    [key, ttlMs, opts?.persist],
  );

  return { data, error, loading, reload, mutate };
}
