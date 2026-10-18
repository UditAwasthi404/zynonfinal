"use client";

/**
 * Remembers the grid/list a post was opened from so the post page can step
 * to the previous/next post (arrow keys, side chevrons) like Instagram.
 * Session-scoped; cleared implicitly when a new list is registered.
 */
const KEY = "zynon.postNav";
const MAX = 300;

export function setPostNav(ids: readonly string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)));
  } catch {
    /* storage full / disabled */
  }
}

export function postNeighbors(id: string): {
  prev: string | null;
  next: string | null;
  index: number;
  total: number;
} {
  try {
    const ids = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as string[];
    const index = ids.indexOf(id);
    if (index < 0) return { prev: null, next: null, index: -1, total: 0 };
    return {
      prev: ids[index - 1] ?? null,
      next: ids[index + 1] ?? null,
      index,
      total: ids.length,
    };
  } catch {
    return { prev: null, next: null, index: -1, total: 0 };
  }
}
