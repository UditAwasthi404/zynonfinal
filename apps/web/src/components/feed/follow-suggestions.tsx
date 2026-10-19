"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { ProfileListUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";

const SUGGESTIONS_KEY = "suggestions:home";

export function FollowSuggestions() {
  const [items, setItems] = useState<ProfileListUser[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const t = useT();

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
    <section className="z-enter">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12px] font-semibold text-[var(--z-muted)]">
          {t("Suggested for you")}
        </p>
        <Link
          href="/suggestions"
          className="text-[11px] font-semibold text-[var(--z-text)] hover:text-[var(--z-accent)]"
        >
          {t("See All")}
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {items.slice(0, 5).map((u) => (
          <li key={u.id} className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link href={`/${u.username}`} className="shrink-0 one-press">
                <Avatar
                  src={u.avatarUrl}
                  name={u.fullName || u.username}
                  size="sm"
                  className="!h-9 !w-9"
                />
              </Link>
              <div className="min-w-0">
                <Link
                  href={`/${u.username}`}
                  className="block truncate text-[12px] font-semibold"
                >
                  {u.username}
                </Link>
                <p className="truncate text-[11px] text-[var(--z-muted)]">
                  {u.fullName || t("Suggested for you")}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy === u.username || u.isFollowing}
              className="shrink-0 text-[11px] font-bold text-[var(--z-accent)] hover:opacity-80 disabled:opacity-50"
              onClick={() => {
                if (u.isFollowing) return;
                setItems((list) =>
                  list.map((x) =>
                    x.id === u.id ? { ...x, isFollowing: true } : x,
                  ),
                );
                setBusy(u.username);
                void api
                  .follow(u.username)
                  .catch(() => {
                    setItems((list) =>
                      list.map((x) =>
                        x.id === u.id ? { ...x, isFollowing: false } : x,
                      ),
                    );
                  })
                  .finally(() => setBusy(null));
              }}
            >
              {u.isFollowing ? t("Following") : t("Follow")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
