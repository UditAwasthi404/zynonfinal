"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api } from "@/lib/api";
import type { FeedMode, FeedPage, PostItem } from "@/lib/types";

const POLL_MS = 60_000;

type FeedInfinite = { pages: FeedPage[]; pageParams: unknown[] };

/**
 * Polls the head of the home feed and reports posts the user hasn't loaded
 * yet. `apply()` merges them into the cached first page without refetching
 * every page that's already on screen.
 */
export function useNewPosts(
  enabled: boolean,
  mode: FeedMode,
  loadedIds: readonly string[],
) {
  const client = useQueryClient();
  const [fresh, setFresh] = useState<PostItem[]>([]);
  const known = useRef<Set<string>>(new Set());

  useEffect(() => {
    known.current = new Set(loadedIds);
  }, [loadedIds]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      if (known.current.size === 0) return;
      try {
        const page = await api.getFeed({ limit: 6, mode });
        if (!alive) return;
        const unseen = page.items.filter((p) => !known.current.has(p.id));
        setFresh((prev) => {
          if (
            prev.length === unseen.length &&
            prev.every((p, i) => p.id === unseen[i]?.id)
          ) {
            return prev;
          }
          return unseen;
        });
      } catch {
        /* offline or rate limited: try again next tick */
      }
    };
    const id = window.setInterval(() => void check(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, mode]);

  const apply = useCallback(() => {
    if (fresh.length === 0) return;
    client.setQueryData<FeedInfinite>(queryKeys.feed.home(mode), (data) => {
      if (!data || data.pages.length === 0) return data;
      const [first, ...rest] = data.pages;
      const have = new Set(data.pages.flatMap((p) => p.items.map((i) => i.id)));
      const add = fresh.filter((p) => !have.has(p.id));
      return {
        ...data,
        pages: [{ ...first, items: [...add, ...first.items] }, ...rest],
      };
    });
    setFresh([]);
  }, [client, fresh, mode]);

  const dismiss = useCallback(() => setFresh([]), []);

  return { fresh, apply, dismiss };
}
