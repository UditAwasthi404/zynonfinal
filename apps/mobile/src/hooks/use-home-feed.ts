import { useCallback, useMemo } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { gcTimes, queryKeys, staleTimes } from "@zynon/shared";
import { api } from "@/lib/api";
import type { PostItem } from "@/lib/types";

const PAGE = 12;

export function useHomeFeed(enabled: boolean) {
  const client = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: queryKeys.feed.home(),
    queryFn: ({ pageParam }) =>
      api.getFeed({ cursor: pageParam ?? undefined, limit: PAGE }),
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

  const onEndReached = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query]);

  const patchItem = useCallback(
    (next: PostItem) => {
      client.setQueryData(queryKeys.feed.home(), (data: typeof query.data) => {
        if (!data) return data;
        return {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((p) => (p.id === next.id ? next : p)),
          })),
        };
      });
    },
    [client, query.data],
  );

  return {
    items,
    isLoading: query.isLoading && items.length === 0,
    isRefreshing: query.isRefetching && !query.isFetchingNextPage,
    refetch: query.refetch,
    onEndReached,
    patchItem,
  };
}
