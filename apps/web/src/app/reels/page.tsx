"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { cld, CldSize, mediaUrl } from "@/lib/media-url";
import { claimPlayback } from "@/lib/music-playback";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { MusicIcon } from "@/components/ui/icons";
import { Avatar } from "@/components/profile/avatar";
import {
  LazyCommentsModal as CommentsModal,
  LazySharePostModal as SharePostModal,
} from "@/components/lazy-modals";
import {
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  ShareIcon,
} from "@/components/feed/post-icons";
import type { IkVideoHandle } from "@/components/media/ik-video-player";
import { LazyIkVideo as IkVideo } from "@/components/media/lazy-ik-video";
import { Button } from "@/components/ui/button";
import { ReelSkeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";

type Rail = "foryou" | "following";

const MUTE_KEY = "zynon.reels.muted";
const CAPTIONS_KEY = "zynon.reels.captions";

function abbreviate(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function readBool(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    if (v === "1") return true;
    if (v === "0") return false;
  } catch {
    /* ignore */
  }
  return fallback;
}

export default function ReelsPage() {
  const router = useRouter();
  const t = useT();
  const { user, loading: authLoading } = useAuth();
  const [rail, setRail] = useState<Rail>("foryou");
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusStop, setFocusStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [paused, setPaused] = useState(false);
  const [showUnmuteHint, setShowUnmuteHint] = useState(false);
  const [commentsFor, setCommentsFor] = useState<PostItem | null>(null);
  const [shareFor, setShareFor] = useState<string | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Map<string, IkVideoHandle>>(new Map());
  /** One shared element for the active reel's attached song (audioUrl). */
  const musicRef = useRef<HTMLAudioElement>(null);
  const watched = useRef<Set<string>>(new Set());
  const likeLocks = useRef<Set<string>>(new Set());
  const lastTap = useRef(0);

  const load = useCallback(
    async (mode: Rail, reset: boolean, cur: string | null) => {
      if (reset) setLoading(true);
      setError(null);
      try {
        const page =
          mode === "following"
            ? await api.getReelsFollowing({
                cursor: reset ? undefined : cur ?? undefined,
              })
            : await api.getReelsForYou({
                cursor: reset ? undefined : cur ?? undefined,
              });
        setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        if (reset && page.items[0]) setActiveId(page.items[0].id);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("Failed to load reels"));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    setMuted(readBool(MUTE_KEY, true));
    setCaptions(readBool(CAPTIONS_KEY, true));
    setShowUnmuteHint(readBool(MUTE_KEY, true));
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/reels");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    setCursor(null);
    watched.current.clear();
    void load(rail, true, null);
  }, [user, rail, load]);

  useEffect(() => {
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [muted]);

  useEffect(() => {
    try {
      localStorage.setItem(CAPTIONS_KEY, captions ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [captions]);

  // Play visible reel (≥60%), pause others
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.reelId;
          if (!id) continue;
          const video = videoRefs.current.get(id);
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            setActiveId(id);
            if (!paused && video) {
              video.setMuted(muted);
              video.setVolume(items.find((i) => i.id === id)?.audioUrl ? 0.35 : 1);
              video.play();
            }
            if (!watched.current.has(id) && !focusStop) {
              watched.current.add(id);
              void api.recordReelWatch(id).then((r) => {
                if (r.focusStop) setFocusStop(true);
              });
            }
          } else if (video) {
            video.pause();
          }
        }
      },
      { root, threshold: [0.6] },
    );
    root.querySelectorAll("[data-reel-id]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items, muted, paused, focusStop]);

  useEffect(() => {
    for (const [id, video] of videoRefs.current) {
      video.setMuted(muted);
      video.setVolume(items.find((i) => i.id === id)?.audioUrl ? 0.35 : 1);
      if (id === activeId && !paused) video.play();
      else video.pause();
    }
  }, [activeId, muted, paused, items]);

  // Attached song: follow the active reel, mute and pause state.
  useEffect(() => {
    const el = musicRef.current;
    if (!el) return;
    const post = items.find((i) => i.id === activeId);
    const src = post?.audioUrl ? mediaUrl(post.audioUrl) : "";
    if (!post || !src || focusStop) {
      el.pause();
      if (el.getAttribute("src")) {
        el.removeAttribute("src");
        delete el.dataset.reelId;
        el.load();
      }
      return;
    }
    if (el.dataset.reelId !== post.id) {
      el.src = src;
      el.dataset.reelId = post.id;
    }
    el.muted = muted;
    if (paused || document.hidden) {
      el.pause();
    } else {
      claimPlayback(el);
      void el.play().catch(() => undefined);
    }
  }, [activeId, items, muted, paused, focusStop]);

  // Pause when tab hidden
  useEffect(() => {
    function onVis() {
      const music = musicRef.current;
      if (document.hidden) {
        for (const video of videoRefs.current.values()) video.pause();
        music?.pause();
      } else if (activeId && !paused) {
        videoRefs.current.get(activeId)?.play();
        if (music?.getAttribute("src")) void music.play().catch(() => undefined);
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [activeId, paused]);

  const scrollToIndex = useCallback((index: number) => {
    const root = scrollerRef.current;
    if (!root) return;
    const slide = root.children[index] as HTMLElement | undefined;
    slide?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const activeIndex = items.findIndex((i) => i.id === activeId);

  function go(delta: number) {
    if (focusStop) return;
    const next = Math.max(0, Math.min(items.length - 1, activeIndex + delta));
    if (next === activeIndex && delta > 0 && cursor) {
      void load(rail, false, cursor).then(() => {
        scrollToIndex(activeIndex + 1);
      });
      return;
    }
    scrollToIndex(next);
  }

  async function toggleLike(post: PostItem) {
    if (likeLocks.current.has(post.id)) return;
    likeLocks.current.add(post.id);
    const nextLiked = !post.likedByViewer;
    setItems((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              likedByViewer: nextLiked,
              likesCount: Math.max(
                0,
                (p.likesCount ?? 0) + (nextLiked ? 1 : -1),
              ),
            }
          : p,
      ),
    );
    try {
      const res = nextLiked
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      setItems((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, likedByViewer: res.liked, likesCount: res.likesCount }
            : p,
        ),
      );
    } catch {
      setItems((prev) =>
        prev.map((p) => (p.id === post.id ? post : p)),
      );
      toast.error(t("Couldn't like. Try again."));
    } finally {
      window.setTimeout(() => likeLocks.current.delete(post.id), 280);
    }
  }

  async function toggleSave(post: PostItem) {
    const next = !post.savedByViewer;
    setItems((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, savedByViewer: next } : p)),
    );
    try {
      if (next) await api.savePost(post.id);
      else await api.unsavePost(post.id);
    } catch {
      setItems((prev) =>
        prev.map((p) => (p.id === post.id ? post : p)),
      );
      toast.error(t("Couldn't save. Try again."));
    }
  }

  async function toggleFollow(post: PostItem) {
    if (!post.author) return;
    const following = Boolean(post.author && (post as PostItem & { followingAuthor?: boolean }).followingAuthor);
    // optimistic via local map
    setItems((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, followingAuthor: !following } as PostItem & { followingAuthor?: boolean }
          : p,
      ),
    );
    try {
      if (following) await api.unfollow(post.author.username);
      else await api.follow(post.author.username);
    } catch {
      toast.error(t("Couldn't update follow."));
    }
  }

  function onSlideTap(post: PostItem) {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      setBurstId(post.id);
      window.setTimeout(() => setBurstId(null), 400);
      if (!post.likedByViewer) void toggleLike(post);
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
    setPaused((p) => !p);
  }

  function onKeyDown(e: ReactKeyboardEvent | KeyboardEvent) {
    const key = e.key;
    if (key === "ArrowDown" || key === "j" || key === "J") {
      e.preventDefault();
      go(1);
    } else if (key === "ArrowUp" || key === "k" || key === "K") {
      e.preventDefault();
      go(-1);
    } else if (key === " " || key === "Spacebar") {
      e.preventDefault();
      setPaused((p) => !p);
    } else if (key === "m" || key === "M") {
      setMuted((m) => !m);
      setShowUnmuteHint(false);
    } else if (key === "l" || key === "L") {
      const cur = items.find((i) => i.id === activeId);
      if (cur) void toggleLike(cur);
    } else if (key === "c" || key === "C") {
      const cur = items.find((i) => i.id === activeId);
      if (cur) setCommentsFor(cur);
    }
  }

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      onKeyDown(e);
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, items, cursor, rail, focusStop]);

  if (authLoading || !user) {
    return (
      <div className="flex h-dvh items-center justify-center bg-black">
        <ReelSkeleton />
      </div>
    );
  }

  return (
    <AppShell>
      <audio ref={musicRef} loop preload="auto" className="hidden" />
      <div className="relative mx-auto flex w-full max-w-[420px] flex-col md:max-w-5xl md:flex-row md:items-stretch md:justify-center md:gap-6 md:px-4 md:py-4">
        <div className="relative w-full md:max-w-[420px]">
          {/* Top chrome */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="pointer-events-auto flex gap-1 rounded-full bg-black/35 p-1 backdrop-blur-sm">
              {(
                [
                  ["foryou", "For you"],
                  ["following", "Following"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRail(id)}
                  className={[
                    "rounded-full px-3 py-1.5 text-[12px] font-semibold text-white",
                    rail === id ? "bg-white/25" : "opacity-70 hover:opacity-100",
                  ].join(" ")}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="pointer-events-auto rounded-full bg-black/35 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur-sm"
              onClick={() => setCaptions((c) => !c)}
              aria-pressed={captions}
            >
              {captions ? t("CC on") : t("CC off")}
            </button>
          </div>

          {error ? (
            <div className="absolute inset-x-4 top-20 z-20 rounded-[var(--z-radius)] bg-black/70 px-3 py-2 text-center text-sm text-white">
              {error}{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void load(rail, true, null)}
              >
                {t("Retry")}
              </button>
            </div>
          ) : null}

          {focusStop ? (
            <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="font-display text-xl font-semibold">{t("Focus stop")}</p>
              <p className="text-sm text-[var(--z-muted)]">
                {t("You’ve hit your Reels limit for this hour.")}
              </p>
              <Button onClick={() => setFocusStop(false)}>{t("Continue anyway")}</Button>
            </div>
          ) : loading && items.length === 0 ? (
            <div className="h-[calc(100dvh-4.25rem-env(safe-area-inset-bottom,0px))] md:h-[min(85dvh,760px)] md:rounded-[var(--z-radius-lg)] md:overflow-hidden">
              <ReelSkeleton />
            </div>
          ) : items.length === 0 ? (
            <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-2 px-6 text-center">
              <p className="font-display text-lg font-semibold">{t("No reels yet")}</p>
              <p className="text-sm text-[var(--z-muted)]">
                {t("Share a video as a Reel from Create.")}
              </p>
              <Button variant="secondary" onClick={() => router.push("/explore")}>
                {t("Explore")}
              </Button>
            </div>
          ) : (
            <div
              ref={scrollerRef}
              className="h-[calc(100dvh-4.25rem-env(safe-area-inset-bottom,0px))] snap-y snap-mandatory overflow-y-scroll overscroll-y-contain md:h-[min(85dvh,760px)] md:rounded-[var(--z-radius-lg)] md:overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              tabIndex={0}
              aria-label={t("Reels")}
            >
              {items.map((post, index) => {
                const followingAuthor = Boolean(
                  (post as PostItem & { followingAuthor?: boolean }).followingAuthor,
                );
                return (
                  <section
                    key={post.id}
                    data-reel-id={post.id}
                    className="relative h-full min-h-[calc(100dvh-4.25rem-env(safe-area-inset-bottom,0px))] w-full snap-start snap-always bg-black md:min-h-[min(85dvh,760px)]"
                  >
                    <Suspense
                      fallback={
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cld(post.imageUrl, { w: CldSize.reelPoster, poster: true })}
                          alt=""
                          fetchPriority={index === 0 ? "high" : "auto"}
                          loading={index <= 1 ? "eager" : "lazy"}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      }
                    >
                    <IkVideo
                      ref={(handle) => {
                        if (handle) videoRefs.current.set(post.id, handle);
                        else videoRefs.current.delete(post.id);
                      }}
                      src={post.imageUrl}
                      poster={cld(post.imageUrl, {
                        w: CldSize.reelPoster,
                        poster: true,
                      })}
                      variant="reel"
                      muted={muted}
                      volume={post.audioUrl ? 0.35 : 1}
                      loop
                      autoPlay={false}
                      controls={false}
                      preload={
                        Math.abs(index - Math.max(0, activeIndex)) <= 1
                          ? "auto"
                          : "metadata"
                      }
                      className="absolute inset-0 h-full w-full"
                      onClick={() => onSlideTap(post)}
                    />
                    </Suspense>

                    {paused && activeId === post.id ? (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="rounded-full bg-black/45 px-4 py-3 text-white backdrop-blur-sm">
                          ▶
                        </span>
                      </div>
                    ) : null}

                    {burstId === post.id ? (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="z-heart-burst text-[var(--z-like)] drop-shadow-lg">
                          <HeartIcon filled size={88} />
                        </span>
                      </div>
                    ) : null}

                    {/* Action rail */}
                    <div className="absolute bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] right-2 z-10 flex flex-col items-center gap-3 md:bottom-24">
                      {post.author ? (
                        <Link
                          href={`/${post.author.username}`}
                          className="relative mb-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Avatar
                            src={post.author.avatarUrl}
                            name={post.author.username}
                            size="md"
                            className="!h-11 !w-11 ring-2 ring-white"
                          />
                          {!followingAuthor && !post.isOwn ? (
                            <button
                              type="button"
                              aria-label={t("Follow")}
                              className="absolute -bottom-1 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--z-accent)] text-[11px] font-bold text-[var(--z-ink-fg)]"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void toggleFollow(post);
                              }}
                            >
                              +
                            </button>
                          ) : null}
                        </Link>
                      ) : null}

                      <RailButton
                        label={post.likedByViewer ? t("Unlike") : t("Like")}
                        count={post.likesCount}
                        active={Boolean(post.likedByViewer)}
                        like
                        onClick={() => void toggleLike(post)}
                      >
                        <HeartIcon filled={Boolean(post.likedByViewer)} />
                      </RailButton>
                      <RailButton
                        label={t("Comment")}
                        count={post.commentsCount}
                        onClick={() => setCommentsFor(post)}
                      >
                        <CommentIcon />
                      </RailButton>
                      <RailButton
                        label={t("Share")}
                        onClick={() => setShareFor(post.id)}
                      >
                        <ShareIcon />
                      </RailButton>
                      <RailButton
                        label={post.savedByViewer ? t("Unsave") : t("Save")}
                        active={Boolean(post.savedByViewer)}
                        onClick={() => void toggleSave(post)}
                      >
                        <BookmarkIcon filled={Boolean(post.savedByViewer)} />
                      </RailButton>
                      <button
                        type="button"
                        aria-label={
                          post.audioTitle
                            ? `${t("Audio")}: ${post.audioTitle}. ${muted ? t("Unmute") : t("Mute")}`
                            : muted
                              ? t("Unmute")
                              : t("Mute")
                        }
                        title={post.audioTitle ?? t("Original audio")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMuted((m) => !m);
                          setShowUnmuteHint(false);
                        }}
                        className="mt-1 h-9 w-9 overflow-hidden rounded-[10px] border-2 border-white bg-neutral-800 shadow"
                      >
                        <span
                          className={[
                            "block h-full w-full",
                            activeId === post.id && !paused && !muted ? "z-disc-spin" : "",
                          ].join(" ")}
                        >
                          {post.author?.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cld(post.author.avatarUrl, { w: 72 })}
                              alt=""
                              className="h-full w-full object-cover"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-white">
                              <MusicIcon size={16} aria-hidden />
                            </span>
                          )}
                        </span>
                      </button>
                    </div>

                    {/* Caption block */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-24 text-white md:pb-8">
                      <div className="pointer-events-auto max-w-[78%]">
                        {post.author ? (
                          <Link
                            href={`/${post.author.username}`}
                            className="mb-1.5 inline-flex items-center gap-2 text-sm font-semibold"
                          >
                            @{post.author.username}
                          </Link>
                        ) : null}
                        {captions && post.caption ? (
                          <p className="line-clamp-2 text-sm leading-snug text-white/95">
                            {post.caption}
                          </p>
                        ) : null}
                        {post.audioTitle ? (
                          <Link
                            href={`/audio/${encodeURIComponent(post.audioTitle)}?from=${post.id}`}
                            className="mt-1.5 block truncate text-[12px] text-white/75 hover:text-white hover:underline"
                          >
                            <span className="inline-flex items-center gap-1">
                              <MusicIcon size={12} aria-hidden />
                              {post.audioTitle}
                            </span>
                          </Link>
                        ) : null}
                      </div>
                      <div className="pointer-events-auto mt-3 flex items-center gap-2">
                        {post.audioTitle ? (
                          <Link
                            href={`/audio/${encodeURIComponent(post.audioTitle)}?from=${post.id}`}
                            className="rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold backdrop-blur-sm hover:bg-white/25"
                          >
                            <span className="inline-flex items-center gap-1">
                              <MusicIcon size={12} aria-hidden />
                              {t("Use audio")}
                            </span>
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          className="rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold backdrop-blur-sm"
                          onClick={() => {
                            setMuted((m) => !m);
                            setShowUnmuteHint(false);
                          }}
                          aria-label={muted ? t("Unmute") : t("Mute")}
                        >
                          {muted ? t("Muted") : t("Sound on")}
                        </button>
                        {showUnmuteHint && muted ? (
                          <span className="text-[12px] text-white/80">
                            {t("Tap to unmute")}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Progress */}
                    <ReelProgress videoRef={videoRefs} id={post.id} active={activeId === post.id} />
                  </section>
                );
              })}

              {!cursor && items.length > 0 ? (
                <div className="flex h-[40dvh] snap-start flex-col items-center justify-center gap-3 bg-[var(--z-bg)] px-6 text-center">
                  <p className="font-display text-lg font-semibold">
                    {t("You’re all caught up")}
                  </p>
                  <Button variant="secondary" onClick={() => router.push("/explore")}>
                    {t("Explore")}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Desktop side controls */}
        <div className="hidden flex-col justify-center gap-3 md:flex">
          <Button variant="secondary" aria-label={t("Previous reel")} onClick={() => go(-1)}>
            ↑
          </Button>
          <Button variant="secondary" aria-label={t("Next reel")} onClick={() => go(1)}>
            ↓
          </Button>
          <p className="max-w-[9rem] text-[12px] leading-snug text-[var(--z-muted)]">
            {t("↑↓ or J/K · Space pause · M mute · L like · C comments")}
          </p>
        </div>
      </div>

      {commentsFor ? (
        <CommentsModal
          open
          post={commentsFor}
          onClose={() => setCommentsFor(null)}
          onCountChange={(count) => {
            setItems((prev) =>
              prev.map((p) =>
                p.id === commentsFor.id ? { ...p, commentsCount: count } : p,
              ),
            );
          }}
        />
      ) : null}
      {shareFor ? (
        <SharePostModal
          open
          postId={shareFor}
          onClose={() => setShareFor(null)}
        />
      ) : null}
    </AppShell>
  );
}

function RailButton({
  children,
  label,
  count,
  onClick,
  active,
  like,
}: {
  children: React.ReactNode;
  label: string;
  count?: number;
  onClick: () => void;
  active?: boolean;
  like?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={[
        "flex flex-col items-center gap-0.5 text-white drop-shadow",
        like && active ? "text-[var(--z-like)]" : "",
        active && !like ? "text-[var(--z-accent)]" : "",
      ].join(" ")}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/25 backdrop-blur-sm transition-transform active:scale-[0.97]">
        {children}
      </span>
      {typeof count === "number" ? (
        <span className="text-[11px] font-semibold tabular-nums">
          {abbreviate(count)}
        </span>
      ) : null}
    </button>
  );
}

function ReelProgress({
  videoRef,
  id,
  active,
}: {
  videoRef: React.MutableRefObject<Map<string, IkVideoHandle>>;
  id: string;
  active: boolean;
}) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    if (!active) return;
    const handle = videoRef.current.get(id);
    const player = handle?.getPlayer();
    if (!player) return;
    function tick() {
      const p = videoRef.current.get(id)?.getPlayer();
      if (!p) return;
      const dur = p.duration();
      if (!dur || !Number.isFinite(dur)) return;
      setPct((p.currentTime() / dur) * 100);
    }
    player.on("timeupdate", tick);
    return () => {
      player.off("timeupdate", tick);
    };
  }, [active, id, videoRef]);
  return (
    <div className="absolute inset-x-0 top-0 z-30 h-0.5 bg-white/20">
      <div
        className="h-full bg-white transition-[width] duration-150 ease-linear"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
