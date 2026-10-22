"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { ProfileListUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { Link000, Link001 } from "@/components/ui/skiper-ui/skiper40";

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

  return (
    <section className="z-enter">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
          {t("Suggested for you")}
        </p>
        <Link001
          href="/suggestions"
          className="text-[12px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
        >
          {t("See All")}
        </Link001>
      </div>
      {items.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface-soft)]/50 p-3.5 text-center">
          <p className="text-[12px] text-[var(--z-muted)]">
            {t("Discover creators, friends, and communities across Zynon.")}
          </p>
          <Link
            href="/search"
            className="mt-2.5 inline-flex rounded-full border border-[var(--z-border-strong)] bg-[var(--z-surface)] px-3.5 py-1 text-[12px] font-semibold text-[var(--z-text)] transition-colors hover:border-[var(--z-accent)] hover:text-[var(--z-accent-text)]"
          >
            {t("Explore")}
          </Link>
        </div>
      ) : (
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
                <Link000
                  href={`/${u.username}`}
                  className="truncate text-[12px] font-semibold"
                >
                  {u.username}
                </Link000>
                <p className="truncate text-[11px] text-[var(--z-muted)]">
                  {u.fullName || t("Suggested for you")}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy === u.username || u.isFollowing}
              className="shrink-0 rounded-full border border-[var(--z-border-strong)] bg-[var(--z-surface-soft)] px-3.5 py-1 text-[12px] font-semibold text-[var(--z-text)] transition-colors hover:border-[var(--z-accent)] hover:bg-[var(--z-accent)] hover:text-white disabled:opacity-50"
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
      )}
    </section>
  );
}
