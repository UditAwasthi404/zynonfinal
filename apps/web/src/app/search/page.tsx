"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { ProfileListUser } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";

function searchKey(term: string) {
  return `search:profiles:${term.toLowerCase()}`;
}

export default function SearchPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProfileListUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/search");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    const term = q.trim();
    if (term.length < 1) {
      setResults([]);
      setError(null);
      return;
    }
    const key = searchKey(term);
    const t = window.setTimeout(() => {
      const cached = cachePeek<ProfileListUser[]>(key);
      if (cached) {
        setResults(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      void cachedQuery(key, () => api.searchProfiles(term), {
        ttlMs: CacheTTL.search,
        staleWhileRevalidate: true,
      })
        .then(setResults)
        .catch((err) => {
          setError(err instanceof ApiError ? err.message : "Search failed");
          if (!cached) setResults([]);
        })
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(t);
  }, [q, user]);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening Search…" />;
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-6">
          <h1 className="z-page-title">Search</h1>
          <p className="z-page-sub">Find people on Zynon</p>
        </header>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search username or name"
          autoFocus
          className="z-search-field mb-6"
          aria-label="Search people"
        />

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {loading ? (
          <p className="py-12 text-center text-sm text-[var(--z-muted)]">
            Searching…
          </p>
        ) : q.trim().length === 0 ? (
          <EmptyState
            title="Search people"
            description="Type a name or username to find accounts to follow."
            icon={
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="m16 16 4 4" />
              </svg>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            title="No people found"
            description="Try another spelling or a shorter username."
          />
        ) : (
          <ul className="overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]">
            {results.map((r) => (
              <li
                key={r.id}
                className="z-list-row border-b border-[var(--z-border)] last:border-b-0"
              >
                <Link
                  href={`/${r.username}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <Avatar
                    src={r.avatarUrl}
                    name={r.fullName || r.username}
                    size="sm"
                    className="!h-10 !w-10"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {r.fullName || r.username}
                    </p>
                    <p className="truncate text-xs text-[var(--z-muted)]">
                      @{r.username}
                    </p>
                  </div>
                </Link>
                <Button
                  variant={r.isFollowing ? "secondary" : "primary"}
                  className="h-8 shrink-0 px-3 text-xs"
                  disabled={busy === r.username}
                  onClick={() => {
                    setBusy(r.username);
                    void (async () => {
                      try {
                        if (r.isFollowing) {
                          await api.unfollow(r.username);
                          setResults((prev) =>
                            prev.map((x) =>
                              x.id === r.id
                                ? { ...x, isFollowing: false }
                                : x,
                            ),
                          );
                        } else {
                          const res = await api.follow(r.username);
                          setResults((prev) =>
                            prev.map((x) =>
                              x.id === r.id
                                ? { ...x, isFollowing: res.following }
                                : x,
                            ),
                          );
                        }
                      } finally {
                        setBusy(null);
                      }
                    })();
                  }}
                >
                  {r.isFollowing ? "Following" : "Follow"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </AppShell>
  );
}
