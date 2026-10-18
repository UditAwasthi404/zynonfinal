"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { PostItem, ProfileListUser } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { MediaFrame } from "@/components/media/media-frame";
import { postPath } from "@/lib/post-url";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { GridSkeleton, UserRowSkeleton } from "@/components/ui/skeleton";

type Tab = "top" | "accounts" | "tags" | "posts";

const RECENT_KEY = "zynon.recentSearches";

function searchKey(term: string) {
  return `search:profiles:${term.toLowerCase()}`;
}

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function pushRecent(term: string) {
  const next = [term, ...readRecent().filter((t) => t !== term)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export default function SearchPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("top");
  const [people, setPeople] = useState<ProfileListUser[]>([]);
  const [tagPosts, setTagPosts] = useState<PostItem[]>([]);
  const [tagName, setTagName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  const term = q.trim();
  const tagQuery = term.replace(/^#/, "");
  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/search");
  }, [authLoading, user, router]);

  useEffect(() => {
    setRecent(readRecent());
  }, []);

  useEffect(() => {
    if (term.startsWith("#") && tab === "top") setTab("tags");
  }, [term, tab]);

  useEffect(() => {
    if (!user) return;
    if (term.length < 1) {
      setPeople([]);
      setTagPosts([]);
      setTagName(null);
      setError(null);
      setLoading(false);
      return;
    }

    const t = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      const key = searchKey(term);
      const cached = cachePeek<ProfileListUser[]>(key);
      if (cached) setPeople(cached);

      const peopleReq = cachedQuery(key, () => api.searchProfiles(term), {
        ttlMs: CacheTTL.search,
        staleWhileRevalidate: true,
      })
        .then((r) => {
          setPeople(r);
          pushRecent(term);
          setRecent(readRecent());
        })
        .catch((err) => {
          setError(err instanceof ApiError ? err.message : "Search failed");
          if (!cached) setPeople([]);
        });

      const tagReq =
        tagQuery.length >= 1
          ? api
              .postsByTag(tagQuery, { limit: 24 })
              .then((r) => {
                setTagName(r.name);
                setTagPosts(r.items);
              })
              .catch(() => {
                setTagName(tagQuery);
                setTagPosts([]);
              })
          : Promise.resolve();

      void Promise.all([peopleReq, tagReq]).finally(() => setLoading(false));
    }, 200);

    return () => window.clearTimeout(t);
  }, [q, user, term, tagQuery]);

  const showPeople = tab === "top" || tab === "accounts";
  const showTags = tab === "top" || tab === "tags";
  const showPosts = tab === "top" || tab === "posts" || tab === "tags";

  const empty = useMemo(
    () =>
      !loading &&
      term.length > 0 &&
      people.length === 0 &&
      tagPosts.length === 0,
    [loading, term, people.length, tagPosts.length],
  );

  if (authLoading || !user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-8">
        <UserRowSkeleton />
      </div>
    );
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-4">
          <h1 className="z-page-title">Search</h1>
          <p className="z-page-sub">People, tags, and posts</p>
        </header>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search people or #tags"
          autoFocus
          className="z-search-field mb-4"
          aria-label="Search"
        />

        {term.length > 0 ? (
          <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
            {(
              [
                ["top", "Top"],
                ["accounts", "Accounts"],
                ["tags", "Tags"],
                ["posts", "Posts"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={[
                  "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                  tab === id
                    ? "bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                    : "border border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {term.length === 0 ? (
          <div className="space-y-6">
            {recent.length > 0 ? (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">Recent</p>
                  <button
                    type="button"
                    className="text-[12px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-danger)]"
                    onClick={() => {
                      localStorage.removeItem(RECENT_KEY);
                      setRecent([]);
                    }}
                  >
                    Clear
                  </button>
                </div>
                <ul className="space-y-1">
                  {recent.map((r) => (
                    <li key={r}>
                      <button
                        type="button"
                        className="w-full rounded-[var(--z-radius)] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                        onClick={() => setQ(r)}
                      >
                        {r}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <EmptyState
              title="Find people and tags"
              description="Try a name, or search #zynon to open a tag."
              icon={
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <circle cx="11" cy="11" r="6.5" />
                  <path strokeLinecap="round" d="m16 16 4 4" />
                </svg>
              }
              action={
                <Button variant="secondary" onClick={() => router.push("/explore")}>
                  Browse Explore
                </Button>
              }
            />
          </div>
        ) : loading && people.length === 0 && tagPosts.length === 0 ? (
          tab === "posts" || tab === "tags" ? (
            <GridSkeleton />
          ) : (
            <UserRowSkeleton />
          )
        ) : empty ? (
          <EmptyState
            title={`No results for “${term}”`}
            description="Check the spelling or try a different word."
            action={
              <Button variant="secondary" onClick={() => router.push("/explore")}>
                Explore
              </Button>
            }
          />
        ) : (
          <div className="space-y-8">
            {showTags && tagName ? (
              <section>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">#{tagName}</p>
                    <p className="text-[12px] text-[var(--z-muted)]">
                      {tagPosts.length} post{tagPosts.length === 1 ? "" : "s"} loaded
                    </p>
                  </div>
                  <Link
                    href={`/tag/${encodeURIComponent(tagName)}`}
                    className="text-sm font-semibold text-[var(--z-accent)]"
                  >
                    View tag
                  </Link>
                </div>
              </section>
            ) : null}

            {showPeople && people.length > 0 ? (
              <section>
                {tab === "top" ? (
                  <p className="mb-2 text-sm font-semibold">Accounts</p>
                ) : null}
                <ul className="divide-y divide-[var(--z-border)] rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)]">
                  {people.map((u) => (
                    <li
                      key={u.id}
                      className="flex items-center gap-3 px-3 py-2.5"
                    >
                      <Link
                        href={`/${u.username}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <Avatar
                          src={u.avatarUrl}
                          name={u.fullName || u.username}
                          size="sm"
                          className="!h-10 !w-10"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">
                            {u.username}
                          </span>
                          {u.fullName ? (
                            <span className="block truncate text-[12px] text-[var(--z-muted)]">
                              {u.fullName}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                      {!u.isOwnProfile ? (
                        <Button
                          size="sm"
                          variant={u.isFollowing ? "secondary" : "primary"}
                          disabled={busy === u.username}
                          onClick={() => {
                            setBusy(u.username);
                            const op = u.isFollowing
                              ? api.unfollow(u.username)
                              : api.follow(u.username);
                            void op
                              .then(() => {
                                setPeople((prev) =>
                                  prev.map((p) =>
                                    p.id === u.id
                                      ? { ...p, isFollowing: !u.isFollowing }
                                      : p,
                                  ),
                                );
                              })
                              .finally(() => setBusy(null));
                          }}
                        >
                          {u.isFollowing ? "Following" : "Follow"}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {showPosts && tagPosts.length > 0 ? (
              <section>
                {tab === "top" ? (
                  <p className="mb-2 text-sm font-semibold">Posts</p>
                ) : null}
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  {tagPosts.map((post) => (
                    <Link
                      key={post.id}
                      href={postPath(post.id)}
                      className="relative aspect-square overflow-hidden rounded-[var(--z-radius-sm)] bg-[var(--z-surface-soft)]"
                    >
                      <MediaFrame
                        src={post.imageUrl}
                        mediaType={post.mediaType}
                        alt={post.altText ?? post.caption ?? "Post"}
                        mode="grid"
                        className="h-full w-full object-cover"
                      />
                      {post.mediaType === "VIDEO" || post.isReel ? (
                        <span className="absolute right-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          ▶
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>
    </AppShell>
  );
}
