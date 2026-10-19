"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { api } from "@/lib/api";
import { CacheTTL, cacheInvalidate, cachedQuery } from "@/lib/query-cache";
import type { ProfileListUser } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const SUGGESTIONS_KEY = "suggestions:home";

export default function SuggestionsPage() {
  const t = useT();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<ProfileListUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/suggestions");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    void cachedQuery(SUGGESTIONS_KEY, () => api.suggestions(), {
      ttlMs: CacheTTL.suggestions,
      staleWhileRevalidate: true,
    })
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [user]);

  async function toggleFollow(u: ProfileListUser) {
    if (busy) return;
    setBusy(u.username);
    const next = !u.isFollowing;
    setItems((list) =>
      list.map((x) => (x.id === u.id ? { ...x, isFollowing: next } : x)),
    );
    try {
      if (next) await api.follow(u.username);
      else await api.unfollow(u.username);
      cacheInvalidate(SUGGESTIONS_KEY);
    } catch {
      setItems((list) =>
        list.map((x) =>
          x.id === u.id ? { ...x, isFollowing: !next } : x,
        ),
      );
    } finally {
      setBusy(null);
    }
  }

  if (authLoading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Skeleton className="h-10 w-40" />
      </div>
    );
  }

  return (
    <AppShell>
      <div className="z-main mx-auto w-full max-w-lg px-4 py-6">
        <header className="mb-5">
          <button
            type="button"
            className="mb-3 text-[13px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
            onClick={() => router.back()}
          >
            ← Back
          </button>
          <h1 className="text-xl font-semibold tracking-tight">
            {t("Suggested for you")}
          </h1>
          <p className="mt-1 text-sm text-[var(--z-muted)]">
            People you may want to follow
          </p>
        </header>

        {loading ? (
          <ul className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-10 text-center">
            <p className="font-semibold">No suggestions right now</p>
            <p className="mt-1 text-sm text-[var(--z-muted)]">
              Follow a few people and check back later.
            </p>
            <Button
              className="mt-4"
              variant="secondary"
              onClick={() => router.push("/search")}
            >
              {t("Search")}
            </Button>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)]">
            {items.map((u) => (
              <li
                key={u.id}
                className="flex items-center justify-between gap-3 border-b border-[var(--z-border)] px-4 py-3 last:border-b-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Link href={`/${u.username}`} className="shrink-0">
                    <Avatar
                      src={u.avatarUrl}
                      name={u.fullName || u.username}
                      size="md"
                      className="!h-12 !w-12"
                    />
                  </Link>
                  <div className="min-w-0">
                    <Link
                      href={`/${u.username}`}
                      className="block truncate text-[14px] font-semibold"
                    >
                      {u.username}
                    </Link>
                    <p className="truncate text-[12px] text-[var(--z-muted)]">
                      {u.fullName || t("Suggested for you")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy === u.username}
                  onClick={() => void toggleFollow(u)}
                  className={[
                    "shrink-0 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-50",
                    u.isFollowing
                      ? "bg-[var(--z-surface-soft)] text-[var(--z-text)]"
                      : "bg-[var(--z-accent)] text-[var(--z-accent-ink)]",
                  ].join(" ")}
                >
                  {u.isFollowing ? t("Following") : t("Follow")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
