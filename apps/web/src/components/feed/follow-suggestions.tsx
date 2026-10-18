"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { ProfileListUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

const SUGGESTIONS_KEY = "suggestions:home";

export function FollowSuggestions() {
  const [items, setItems] = useState<ProfileListUser[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const warm = cachePeek<ProfileListUser[]>(SUGGESTIONS_KEY);
    if (warm) setItems(warm);
    void cachedQuery(SUGGESTIONS_KEY, () => api.suggestions(), {
      ttlMs: CacheTTL.suggestions,
      staleWhileRevalidate: true,
    })
      .then(setItems)
      .catch(() => setItems((prev) => prev));
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-3.5 z-enter">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">People you may know</p>
        </div>
        <Link
          href="/search"
          className="text-xs font-semibold text-[var(--z-accent)] hover:underline"
        >
          See all
        </Link>
      </div>
      <ul className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((u) => (
          <li
            key={u.id}
            className="flex w-[132px] shrink-0 flex-col items-stretch gap-3 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 py-3.5 shadow-[var(--z-shadow-soft)]"
          >
            <Link href={`/${u.username}`} className="flex flex-col items-center gap-2 text-center">
              <Avatar
                src={u.avatarUrl}
                name={u.fullName || u.username}
                size="md"
                className="!h-12 !w-12"
              />
              <span className="w-full truncate text-xs font-semibold">
                {u.username}
              </span>
            </Link>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === u.username || u.isFollowing}
              onClick={() => {
                if (u.isFollowing) return;
                const prev = items;
                setItems((list) =>
                  list.map((x) =>
                    x.id === u.id ? { ...x, isFollowing: true } : x,
                  ),
                );
                setBusy(u.username);
                void api
                  .follow(u.username)
                  .catch(() => setItems(prev))
                  .finally(() => setBusy(null));
              }}
            >
              {u.isFollowing ? "Following" : "Follow"}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
