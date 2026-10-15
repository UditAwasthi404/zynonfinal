import type { PostItem } from "@/lib/types";
import { CacheTTL, cachePeek, cacheSet } from "@/lib/query-cache";

type FeedPage = { items: PostItem[]; nextCursor: string | null };

const FEED_KEYS = ["feed:home:first", "explore:first"] as const;

/** Patch a post inside cached feed/explore pages so nav-back stays in sync. */
export function patchCachedPost(
  postId: string,
  patch: Partial<PostItem> | ((p: PostItem) => PostItem),
) {
  for (const key of FEED_KEYS) {
    const page = cachePeek<FeedPage>(key);
    if (!page?.items?.length) continue;
    let changed = false;
    const items = page.items.map((p) => {
      if (p.id !== postId) return p;
      changed = true;
      return typeof patch === "function" ? patch(p) : { ...p, ...patch };
    });
    if (changed) {
      cacheSet(
        key,
        { ...page, items },
        key.startsWith("explore") ? CacheTTL.explore : CacheTTL.feed,
      );
    }
  }
}

export function prependCachedPost(post: PostItem) {
  for (const key of FEED_KEYS) {
    const page = cachePeek<FeedPage>(key);
    if (!page) continue;
    if (page.items.some((p) => p.id === post.id)) continue;
    cacheSet(
      key,
      { ...page, items: [post, ...page.items] },
      key.startsWith("explore") ? CacheTTL.explore : CacheTTL.feed,
    );
  }
}
