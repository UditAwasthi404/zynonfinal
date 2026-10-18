"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { gcTimes, queryKeys, staleTimes } from "@zynon/shared";
import { api } from "@/lib/api";
import { prependPostToHome, seedPostFromList } from "@/lib/feed-cache";
import { perfMeasureTTFC } from "@/lib/perf";
import type { FeedMode, PostItem } from "@/lib/types";
import { onPostUploaded } from "@/providers/upload-queue-provider";

const PAGE_SIZE = 12;
const PREFETCH_WITHIN = 3;

export function useHomeFeed(enabled: boolean, mode: FeedMode = "FOLLOWING") {
  const client = useQueryClient();
  const measured = useRef(false);

  const query = useInfiniteQuery({
    queryKey: queryKeys.feed.home(mode),
    queryFn: ({ pageParam }) =>
      api.getFeed({
        cursor: pageParam ?? undefined,
        limit: PAGE_SIZE,
        mode,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
    staleTime: staleTimes.feed,
    gcTime: gcTimes.feed,
  });

  const items = useMemo(
    () => query.data?.pages.flatMap((p) => p.items) ?? [],
    [query.data],
  );

  const caughtUp = Boolean(query.data?.pages[0]?.caughtUp);

  useEffect(() => {
    if (!measured.current && items.length > 0) {
      measured.current = true;
      perfMeasureTTFC("home-feed");
    }
  }, [items.length]);

  useEffect(() => {
    return onPostUploaded((post) => {
      prependPostToHome(client, post);
    });
  }, [client]);

  function onNearEnd(index: number) {
    if (
      index >= items.length - PREFETCH_WITHIN &&
      query.hasNextPage &&
      !query.isFetchingNextPage
    ) {
      void query.fetchNextPage();
    }
  }

  function onPostPressIn(post: PostItem) {
    seedPostFromList(client, post);
  }

  return {
    items,
    caughtUp,
    mode: (query.data?.pages[0]?.mode as FeedMode | undefined) ?? mode,
    error: query.error,
    isLoading: query.isLoading && items.length === 0,
    isFetching: query.isFetching,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    refetch: query.refetch,
    fetchNextPage: query.fetchNextPage,
    onNearEnd,
    onPostPressIn,
  };
}
