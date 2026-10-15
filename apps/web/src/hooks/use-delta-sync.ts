"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api } from "@/lib/api";
import { prependPostToHome, patchPostInFeeds } from "@/lib/feed-cache";
import { onRealtime } from "@/lib/socket";
import type { PostItem } from "@/lib/types";

const SINCE_KEY = "zynon.sync.since";

/**
 * On reconnect / visibility, pull GET /sync/changes?since=…
 * and merge into TanStack Query. Realtime events also patch the cache.
 */
export function useDeltaSync(enabled: boolean) {
  const client = useQueryClient();
  const syncing = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    async function run() {
      if (syncing.current) return;
      syncing.current = true;
      try {
        const since =
          (typeof localStorage !== "undefined" &&
            localStorage.getItem(SINCE_KEY)) ||
          new Date(Date.now() - 5 * 60_000).toISOString();
        const delta = await api.changesSince(since);
        for (const post of delta.posts.upserted) {
          patchPostInFeeds(client, post.id, post);
          prependPostToHome(client, post);
        }
        for (const id of delta.posts.deletedIds) {
          client.setQueryData(queryKeys.feed.home(), (data: unknown) => data);
          client.removeQueries({ queryKey: queryKeys.post(id) });
        }
        if (delta.inbox.upserted.length) {
          void client.invalidateQueries({ queryKey: queryKeys.messages.inbox() });
        }
        localStorage.setItem(SINCE_KEY, delta.serverTime);
      } catch {
        /* offline / endpoint not ready */
      } finally {
        syncing.current = false;
      }
    }

    void run();

    const onVis = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVis);

    const offConnect = onRealtime("connect", () => void run());
    const offPost = onRealtime("post:updated", (...args: unknown[]) => {
      const post = args[0] as PostItem | undefined;
      if (post?.id) patchPostInFeeds(client, post.id, post);
    });

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      offConnect();
      offPost();
    };
  }, [enabled, client]);
}
