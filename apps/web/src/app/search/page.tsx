"use client";

import { useT } from "@/lib/i18n";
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
import { setPostNav } from "@/lib/post-nav";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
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
  const t = useT();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("top");
  const [people, setPeople] = useState<ProfileListUser[]>([]);
  const [tagPosts, setTagPosts] = useState<PostItem[]>([]);
  const [tags, setTags] = useState<{ name: string; postCount: number }[]>([]);
  const [captionPosts, setCaptionPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  // Only deliberate picks become "Recent" (not every debounced keystroke).
  const remember = (entry: string) => setRecent(pushRecent(entry));
  const openRecent = (entry: string) => {
    remember(entry);
    if (entry.startsWith("@")) router.push(`/${entry.slice(1)}`);
    else if (entry.startsWith("#"))
      router.push(`/tag/${encodeURIComponent(entry.slice(1))}`);
    else setQ(entry);
  };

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
      setTags([]);
      setCaptionPosts([]);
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
        .then(setPeople)
        .catch((err) => {
          setError(err instanceof ApiError ? err.message : "Search failed");
          if (!cached) setPeople([]);
        });

      const tagReq =
        tagQuery.length >= 1
          ? api
              .postsByTag(tagQuery, { limit: 24 })
              .then((r) => setTagPosts(r.items))
              .catch(() => setTagPosts([]))
          : Promise.resolve();

      const tagsReq = api
        .searchTags(tagQuery)
        .then(setTags)
        .catch(() => setTags([]));

      const captionReq =
        term.length >= 2 && !term.startsWith("#")
          ? api
              .searchPosts(term)
              .then(setCaptionPosts)
              .catch(() => setCaptionPosts([]))
          : Promise.resolve(setCaptionPosts([]));

      void Promise.all([peopleReq, tagReq, tagsReq, captionReq]).finally(() =>
        setLoading(false),
      );
    }, 200);

    return () => window.clearTimeout(t);
  }, [q, user, term, tagQuery]);

  const showPeople = tab === "top" || tab === "accounts";
  const showTags = tab === "top" || tab === "tags";
  const showPosts = tab === "top" || tab === "posts";

  // Exact-tag posts first, then caption matches, without duplicates.
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return [...tagPosts, ...captionPosts].filter((p) =>
      seen.has(p.id) ? false : (seen.add(p.id), true),
    );
  }, [tagPosts, captionPosts]);

  const empty = useMemo(() => {
    if (loading || term.length === 0) return false;
    if (tab === "accounts") return people.length === 0;
    if (tab === "tags") return tags.length === 0;
    if (tab === "posts") return posts.length === 0;
    return people.length === 0 && tags.length === 0 && posts.length === 0;
  }, [loading, term, tab, people.length, tags.length, posts.length]);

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
        {term.length > 0 ? (
          <div className="sticky top-0 z-10 mb-2 border-b border-[var(--z-border)] bg-[var(--z-bg)] px-4 py-2 md:static md:mb-4 md:border-0 md:px-0 md:pt-4">
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--z-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m16.5 16.5 4 4" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && q.trim()) remember(q.trim());
                }}
                placeholder={t("Search")}
                autoFocus
                className="h-10 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] pl-9 pr-3 text-sm outline-none placeholder:text-[var(--z-muted)]"
                aria-label={t("Search")}
              />
            </div>
          </div>
        ) : null}

        {term.length > 0 ? (
          <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
            {(
              [
                ["top", "Top"],
                ["accounts", "People"],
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
                {t(label)}
              </button>
            ))}
          </div>
        ) : null}

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {term.length === 0 ? (
          <div className="space-y-8">
            <header className="pt-2 md:pt-4">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--z-like)]">
                {t("Discovery & exploration")}
              </p>
              <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--z-text)] md:text-[36px]">
                {t("Explore visual culture")}
              </h1>
              <p className="mt-2 max-w-xl text-[13px] text-[var(--z-muted)] md:text-[15px]">
                {t("Search creators, immersive soundscapes, and curated topics crafted in obsidian and aurora tones.")}
              </p>
            </header>

            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--z-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m16.5 16.5 4 4" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && q.trim()) remember(q.trim());
                }}
                placeholder={t("Search #brutalism, creators, exhibitions…")}
                className="h-12 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] pl-11 pr-4 text-[14px] outline-none placeholder:text-[var(--z-muted)] focus:shadow-[0_0_0_2px_var(--z-ring)]"
                aria-label={t("Search")}
              />
            </div>

            {recent.length > 0 ? (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[12px] font-semibold text-[var(--z-muted)]">
                    {t("Recent")}
                  </p>
                  <button
                    type="button"
                    className="text-[11px] font-bold text-[var(--z-muted)] hover:text-[var(--z-danger)]"
                    onClick={() => {
                      localStorage.removeItem(RECENT_KEY);
                      setRecent([]);
                    }}
                  >
                    {t("Clear all")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-1.5 text-[12px] font-semibold hover:border-[var(--z-like)]"
                      onClick={() => openRecent(r)}
                    >
                      {r}
                      <span
                        className="text-[var(--z-muted)]"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = recent.filter((x) => x !== r);
                          setRecent(next);
                          try {
                            localStorage.setItem(RECENT_KEY, JSON.stringify(next));
                          } catch {
                            /* ignore */
                          }
                        }}
                      >
                        ×
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Trending", title: "#architecture", meta: "Explore tags" },
                { label: "Popular", title: "#design", meta: "Curated topics" },
                { label: "Featured", title: "#photography", meta: "Visual culture" },
                { label: "New wave", title: "#reels", meta: "Motion first" },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setQ(card.title)}
                  className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 text-left shadow-[var(--z-shadow-soft)] transition hover:border-[var(--z-like)]"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--z-muted)]">
                    {t(card.label)}
                  </p>
                  <p className="mt-1 text-[16px] font-bold text-[var(--z-accent)]">
                    {card.title}
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--z-muted)]">{t(card.meta)}</p>
                </button>
              ))}
            </section>

            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => router.push("/explore")}>
                {t("Browse Explore")}
              </Button>
            </div>
          </div>
        ) : loading && people.length === 0 && posts.length === 0 && tags.length === 0 ? (
          tab === "posts" || tab === "tags" ? (
            <GridSkeleton />
          ) : (
            <UserRowSkeleton />
          )
        ) : empty ? (
          <EmptyState
            title={t("No results for “{term}”", { term })}
            description={t("Check the spelling or try a different word.")}
            icon={<EmptyIcon name="search" />}
            action={
              <Button variant="secondary" onClick={() => router.push("/explore")}>
                {t("Explore")}
              </Button>
            }
          />
        ) : (
          <div className="space-y-8">
            {showTags && tags.length > 0 ? (
              <section>
                {tab === "top" ? (
                  <p className="mb-2 text-sm font-semibold">Tags</p>
                ) : null}
                <ul className="divide-y divide-[var(--z-border)] rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)]">
                  {(tab === "top" ? tags.slice(0, 3) : tags).map((t) => (
                    <li key={t.name}>
                      <Link
                        href={`/tag/${encodeURIComponent(t.name)}`}
                        onClick={() => remember(`#${t.name}`)}
                        className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[var(--z-hover)]"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--z-border)] text-lg font-semibold"
                          aria-hidden
                        >
                          #
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">
                            #{t.name}
                          </span>
                          <span className="block text-[12px] text-[var(--z-muted)]">
                            {t.postCount.toLocaleString()} post
                            {t.postCount === 1 ? "" : "s"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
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
                        onClick={() => remember(`@${u.username}`)}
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

            {showPosts && posts.length > 0 ? (
              <section>
                {tab === "top" ? (
                  <p className="mb-2 text-sm font-semibold">Posts</p>
                ) : null}
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  {posts.map((post) => (
                    <Link
                      key={post.id}
                      href={postPath(post.id)}
                      onClick={() => setPostNav(posts.map((p) => p.id))}
                      aria-label={`Post${post.author?.username ? ` by ${post.author.username}` : ""}${post.caption ? `: ${post.caption.slice(0, 80)}` : ""}`}
                      className="relative aspect-square overflow-hidden rounded-[var(--z-radius-sm)] bg-[var(--z-surface-soft)]"
                    >
                      <MediaFrame
                        src={post.imageUrl}
                        mediaType={post.mediaType}
                        alt={post.altText ?? post.caption ?? "Post"}
                        mode="grid"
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
