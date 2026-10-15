import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import type { FeedPage, PostItem } from "@/lib/types";

type FeedInfinite = InfiniteData<FeedPage, string | null>;

const FEED_QUERY_KEYS = [queryKeys.feed.home(), queryKeys.feed.explore()] as const;

/** Patch a post across home + explore infinite caches and detail seed. */
export function patchPostInFeeds(
  client: QueryClient,
  postId: string,
  patch: Partial<PostItem> | ((p: PostItem) => PostItem),
) {
  for (const key of FEED_QUERY_KEYS) {
    client.setQueryData<FeedInfinite>(key, (data) => {
      if (!data) return data;
      let changed = false;
      const pages = data.pages.map((page) => ({
        ...page,
        items: page.items.map((p) => {
          if (p.id !== postId) return p;
          changed = true;
          return typeof patch === "function" ? patch(p) : { ...p, ...patch };
        }),
      }));
      return changed ? { ...data, pages } : data;
    });
  }

  const detail = client.getQueryData<PostItem>(queryKeys.post(postId));
  if (detail) {
    client.setQueryData(
      queryKeys.post(postId),
      typeof patch === "function" ? patch(detail) : { ...detail, ...patch },
    );
  }
}

export function prependPostToHome(client: QueryClient, post: PostItem) {
  client.setQueryData<FeedInfinite>(queryKeys.feed.home(), (data) => {
    if (!data) {
      return {
        pages: [{ items: [post], nextCursor: null }],
        pageParams: [null],
      };
    }
    const [first, ...rest] = data.pages;
    if (first.items.some((p) => p.id === post.id)) return data;
    return {
      ...data,
      pages: [
        { ...first, items: [post, ...first.items] },
        ...rest,
      ],
    };
  });
  client.setQueryData(queryKeys.post(post.id), post);
}

export function seedPostFromList(client: QueryClient, post: PostItem) {
  client.setQueryData(queryKeys.post(post.id), (prev: PostItem | undefined) =>
    prev ?? post,
  );
}
