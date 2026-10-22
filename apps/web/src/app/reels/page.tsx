"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { cld, CldSize, mediaUrl } from "@/lib/media-url";
import { claimPlayback, releasePlayback } from "@/lib/music-playback";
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
import {
  ReelVideo,
  type ReelVideoHandle,
} from "@/components/media/reel-video";
import { Button } from "@/components/ui/button";
import { ReelSkeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";

type Rail = "foryou" | "following";

const MUTE_KEY = "zynon.reels.muted";
const CAPTIONS_KEY = "zynon.reels.captions";
const AUTOSCROLL_KEY = "zynon.reels.autoscroll";
const SPEED_KEY = "zynon.reels.speed";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
type Speed = (typeof SPEEDS)[number];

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

function readSpeed(): Speed {
  try {
    const n = Number(localStorage.getItem(SPEED_KEY));
    if (SPEEDS.includes(n as Speed)) return n as Speed;
  } catch {
    /* ignore */
  }
  return 1;
}

type ReelPost = PostItem & { followingAuthor?: boolean };

export default function ReelsPage() {
  const router = useRouter();
  const t = useT();
  const { user, loading: authLoading } = useAuth();
  const [rail, setRail] = useState<Rail>("foryou");
  const [items, setItems] = useState<ReelPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusStop, setFocusStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showUnmuteHint, setShowUnmuteHint] = useState(false);
  const [commentsFor, setCommentsFor] = useState<PostItem | null>(null);
  const [shareFor, setShareFor] = useState<string | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Map<string, ReelVideoHandle>>(new Map());
  const musicRef = useRef<HTMLAudioElement>(null);
  const watched = useRef<Set<string>>(new Set());
  const likeLocks = useRef<Set<string>>(new Set());
  const lastTap = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;

  // Opening the ⋯ menu should NOT pause playback — only comments/share/focus.
  const modalOpen = Boolean(commentsFor || shareFor);
  const effectivelyPaused = paused || modalOpen || focusStop;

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
        setItems((prev) =>
          reset ? page.items : [...prev, ...page.items],
        );
        setCursor(page.nextCursor);
        if (reset && page.items[0]) {
          setActiveId(page.items[0].id);
          setPaused(false);
        }
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : t("Failed to load reels"),
        );
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    setMuted(readBool(MUTE_KEY, true));
    setCaptions(readBool(CAPTIONS_KEY, true));
    setAutoScroll(readBool(AUTOSCROLL_KEY, false));
    setSpeed(readSpeed());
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

  useEffect(() => {
    try {
      localStorage.setItem(AUTOSCROLL_KEY, autoScroll ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [autoScroll]);

  useEffect(() => {
    try {
      localStorage.setItem(SPEED_KEY, String(speed));
    } catch {
      /* ignore */
    }
  }, [speed]);

  // Observe which reel is in view
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.reelId;
          if (!id) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            setActiveId(id);
            if (!watched.current.has(id) && !focusStop) {
              watched.current.add(id);
              void api.recordReelWatch(id).then((r) => {
                if (r.focusStop) setFocusStop(true);
              });
            }
          }
        }
      },
      { root, threshold: [0.55, 0.75] },
    );
    root.querySelectorAll("[data-reel-id]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items, focusStop]);

  // Drive play / pause / mute / rate — only touch the active reel + pause others once
  useEffect(() => {
    for (const [id, video] of videoRefs.current) {
      if (id === activeId) continue;
      video.pause();
    }
    if (!activeId) return;
    const video = videoRefs.current.get(activeId);
    if (!video) return;
    const post = items.find((i) => i.id === activeId);
    video.setMuted(muted);
    video.setVolume(post?.audioUrl ? 0.28 : 1);
    video.setPlaybackRate(speed);
    video.setLoop(!autoScroll);
    if (effectivelyPaused) video.pause();
    else video.play();
  }, [activeId, muted, effectivelyPaused, items, speed, autoScroll]);

  // Attached song track — never remount the <video>; only the audio element
  useEffect(() => {
    const el = musicRef.current;
    if (!el) return;
    const post = items.find((i) => i.id === activeId);
    const src = post?.audioUrl ? mediaUrl(post.audioUrl) : "";
    if (!post || !src || focusStop) {
      el.pause();
      releasePlayback(el);
      if (el.getAttribute("src")) {
        el.removeAttribute("src");
        delete el.dataset.reelId;
        el.load();
      }
      return;
    }
    if (el.dataset.reelId !== post.id) {
      el.pause();
      el.src = src;
      el.dataset.reelId = post.id;
      el.playbackRate = speed;
      el.load();
    } else {
      el.playbackRate = speed;
    }
    el.muted = muted;
    if (effectivelyPaused || document.hidden) {
      el.pause();
    } else {
      claimPlayback(el);
      void el.play().catch(() => undefined);
    }
    return () => {
      releasePlayback(el);
    };
  }, [activeId, items, muted, effectivelyPaused, focusStop, speed]);

  useEffect(() => {
    function onVis() {
      const music = musicRef.current;
      if (document.hidden) {
        for (const video of videoRefs.current.values()) video.pause();
        music?.pause();
      } else if (activeIdRef.current && !paused && !modalOpen) {
        videoRefs.current.get(activeIdRef.current)?.play();
        if (music?.getAttribute("src") && !music.muted) {
          void music.play().catch(() => undefined);
        }
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [paused, modalOpen]);

  const scrollToIndex = useCallback((index: number) => {
    const root = scrollerRef.current;
    if (!root) return;
    const slide = root.querySelectorAll<HTMLElement>("[data-reel-id]")[index];
    slide?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const activeIndex = items.findIndex((i) => i.id === activeId);

  const go = useCallback(
    (delta: number) => {
      if (focusStop) return;
      const next = Math.max(0, Math.min(items.length - 1, activeIndex + delta));
      if (next === activeIndex && delta > 0 && cursor) {
        void load(rail, false, cursor).then(() => {
          scrollToIndex(activeIndex + 1);
        });
        return;
      }
      if (next !== activeIndex) {
        setPaused(false);
        scrollToIndex(next);
      }
    },
    [focusStop, items.length, activeIndex, cursor, load, rail, scrollToIndex],
  );

  // Prefetch next page near the end
  useEffect(() => {
    if (!cursor || loading) return;
    if (activeIndex >= 0 && activeIndex >= items.length - 3) {
      void load(rail, false, cursor);
    }
  }, [activeIndex, items.length, cursor, loading, load, rail]);

  async function toggleLike(post: ReelPost) {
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
      setItems((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      toast.error(t("Couldn't like. Try again."));
    } finally {
      window.setTimeout(() => likeLocks.current.delete(post.id), 280);
    }
  }

  async function toggleSave(post: ReelPost) {
    const next = !post.savedByViewer;
    setItems((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, savedByViewer: next } : p)),
    );
    try {
      if (next) await api.savePost(post.id);
      else await api.unsavePost(post.id);
    } catch {
      setItems((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      toast.error(t("Couldn't save. Try again."));
    }
  }

  async function toggleFollow(post: ReelPost) {
    if (!post.author) return;
    const following = Boolean(post.followingAuthor);
    setItems((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, followingAuthor: !following } : p,
      ),
    );
    try {
      if (following) await api.unfollow(post.author.username);
      else await api.follow(post.author.username);
    } catch {
      setItems((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, followingAuthor: following } : p,
        ),
      );
      toast.error(t("Couldn't update follow."));
    }
  }

  function onSlideTap(post: ReelPost) {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      setBurstId(post.id);
      window.setTimeout(() => setBurstId(null), 450);
      if (!post.likedByViewer) void toggleLike(post);
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
    window.setTimeout(() => {
      if (lastTap.current === now) setPaused((p) => !p);
    }, 280);
  }

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable='true']")) return;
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
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, items, go]);

  if (authLoading || !user) {
    return (
      <div className="flex h-dvh items-center justify-center bg-black">
        <ReelSkeleton />
      </div>
    );
  }

  const slideH =
    "h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom,0px))] md:h-[min(88dvh,820px)]";

  return (
    <AppShell wide>
      <audio ref={musicRef} loop={!autoScroll} preload="auto" className="hidden" />
      <div className="z-reels relative mx-auto flex w-full max-w-[480px] flex-col md:max-w-6xl md:flex-row md:items-center md:justify-center md:gap-5 md:px-4 md:py-3">
        <div className={`relative w-full overflow-hidden bg-black md:max-w-[420px] md:rounded-[28px] md:shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] md:ring-1 md:ring-white/10 ${slideH}`}>
          {/* Top chrome */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pb-8 pt-[max(0.65rem,env(safe-area-inset-top))]">
            <div className="pointer-events-auto flex gap-0.5 rounded-full bg-black/40 p-1 backdrop-blur-md">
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
                    "rounded-full px-3 py-1.5 text-[12px] font-semibold transition",
                    rail === id
                      ? "bg-white text-black"
                      : "text-white/75 hover:text-white",
                  ].join(" ")}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                className="rounded-full bg-black/40 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md"
                onClick={() => setCaptions((c) => !c)}
                aria-pressed={captions}
              >
                {captions ? t("CC on") : t("CC off")}
              </button>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md"
                onClick={() => setSettingsOpen(true)}
                aria-label="More options"
              >
                <MoreDotsIcon />
              </button>
            </div>
          </div>

          {error ? (
            <div className="absolute inset-x-4 top-20 z-30 rounded-[18px] bg-black/75 backdrop-blur-md px-3 py-2 text-center text-sm text-white">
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
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white">
              <p className="text-xl font-semibold">{t("Focus stop")}</p>
              <p className="text-sm text-white/70">
                {t("You’ve hit your Reels limit for this hour.")}
              </p>
              <Button onClick={() => setFocusStop(false)}>
                {t("Continue anyway")}
              </Button>
            </div>
          ) : loading && items.length === 0 ? (
            <ReelSkeleton />
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-white">
              <p className="text-lg font-semibold">{t("No reels yet")}</p>
              <p className="text-sm text-white/65">
                {t("Share a video as a Reel from Create.")}
              </p>
              <Button
                variant="secondary"
                onClick={() => router.push("/search")}
              >
                {t("Explore")}
              </Button>
            </div>
          ) : (
            <div
              ref={scrollerRef}
              className={`h-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
              tabIndex={0}
              aria-label={t("Reels")}
            >
              {items.map((post, index) => {
                const poster = cld(post.imageUrl, {
                  w: CldSize.reelPoster,
                  poster: true,
                });
                return (
                  <section
                    key={post.id}
                    data-reel-id={post.id}
                    className={`relative ${slideH} w-full shrink-0 snap-start snap-always bg-black`}
                  >
                    {/* Poster stays under the video so pause/unmute never flash black */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={poster}
                      alt=""
                      fetchPriority={index === 0 ? "high" : "auto"}
                      loading={index <= 1 ? "eager" : "lazy"}
                      decoding="async"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                    />

                    <ReelVideo
                      ref={(handle) => {
                        if (handle) videoRefs.current.set(post.id, handle);
                        else videoRefs.current.delete(post.id);
                      }}
                      src={post.imageUrl}
                      poster={poster}
                      muted={muted}
                      volume={post.audioUrl ? 0.28 : 1}
                      loop={!autoScroll}
                      playbackRate={speed}
                      preload={
                        Math.abs(index - Math.max(0, activeIndex)) <= 1
                          ? "auto"
                          : "metadata"
                      }
                      onEnded={() => {
                        if (autoScroll && activeIdRef.current === post.id) {
                          go(1);
                        }
                      }}
                      onClick={() => onSlideTap(post)}
                    />

                    {effectivelyPaused && activeId === post.id && !modalOpen ? (
                      <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-black/20">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white shadow-lg backdrop-blur-md">
                          <PlayGlyph />
                        </span>
                      </div>
                    ) : null}

                    {burstId === post.id ? (
                      <div className="pointer-events-none absolute inset-0 z-[6] flex items-center justify-center">
                        <span className="z-heart-burst text-[var(--z-like)] drop-shadow-lg">
                          <HeartIcon filled size={88} />
                        </span>
                      </div>
                    ) : null}

                    {/* Action rail */}
                    <div className="absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-3 z-10 flex flex-col items-center gap-4 md:bottom-28">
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
                          {!post.followingAuthor && !post.isOwn ? (
                            <button
                              type="button"
                              aria-label={t("Follow")}
                              className="absolute -bottom-1 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--z-accent)] text-[11px] font-bold text-[var(--z-accent-ink)]"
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
                        aria-label={muted ? t("Unmute") : t("Mute")}
                        title={post.audioTitle ?? t("Original audio")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMuted((m) => !m);
                          setShowUnmuteHint(false);
                        }}
                        className="mt-1 h-10 w-10 overflow-hidden rounded-[10px] border-2 border-white bg-neutral-800 shadow"
                      >
                        <span
                          className={[
                            "block h-full w-full",
                            activeId === post.id &&
                            !effectivelyPaused &&
                            !muted
                              ? "z-disc-spin"
                              : "",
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

                    {/* Caption */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent pl-5 pr-20 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-32 text-white md:pb-8">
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
                      <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center gap-2">
                        {post.audioTitle ? (
                          <Link
                            href={`/audio/${encodeURIComponent(post.audioTitle)}?from=${post.id}`}
                            className="rounded-full bg-white/15 px-3.5 py-2 text-[12px] font-semibold backdrop-blur-md hover:bg-white/25"
                          >
                            {t("Use audio")}
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          className="rounded-full bg-white/15 px-3.5 py-2 text-[12px] font-semibold backdrop-blur-md"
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

                    <ReelProgress
                      videoRef={videoRefs}
                      id={post.id}
                      active={activeId === post.id}
                      playing={activeId === post.id && !effectivelyPaused}
                    />
                  </section>
                );
              })}

              {!cursor && items.length > 0 ? (
                <div
                  className={`flex ${slideH} snap-start flex-col items-center justify-center gap-3 bg-[var(--z-bg)] px-6 text-center`}
                >
                  <p className="text-lg font-semibold">
                    {t("You’re all caught up")}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => router.push("/search")}
                  >
                    {t("Explore")}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Desktop side controls */}
        <div className="hidden w-36 flex-col justify-center gap-2.5 md:flex">
          <Button
            variant="secondary"
            aria-label={t("Previous reel")}
            onClick={() => go(-1)}
          >
            ↑ Prev
          </Button>
          <Button
            variant="secondary"
            aria-label={t("Next reel")}
            onClick={() => go(1)}
          >
            ↓ Next
          </Button>
          <Button variant="secondary" onClick={() => setSettingsOpen(true)}>
            ⋯ More
          </Button>
          <p className="mt-1 text-[11px] leading-snug text-[var(--z-muted)]">
            {t("↑↓ or J/K · Space pause · M mute · L like · C comments")}
          </p>
        </div>
      </div>

      {settingsOpen ? (
        <PlaybackSheet
          speed={speed}
          autoScroll={autoScroll}
          onSpeed={setSpeed}
          onAutoScroll={setAutoScroll}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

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

function PlaybackSheet({
  speed,
  autoScroll,
  onSpeed,
  onAutoScroll,
  onClose,
}: {
  speed: Speed;
  autoScroll: boolean;
  onSpeed: (s: Speed) => void;
  onAutoScroll: (v: boolean) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/55 p-3 sm:items-center">
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-lift)]">
        <p className="border-b border-[var(--z-border)] px-4 py-3 text-center text-sm font-semibold">
          Options
        </p>
        <div className="px-4 py-4">
          <p className="mb-2 text-[12px] font-semibold tracking-[0.01em] text-[var(--z-muted)]">
            Speed
          </p>
          <div className="flex flex-wrap gap-2">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeed(s)}
                className={[
                  "rounded-full px-3.5 py-2 text-[13px] font-semibold transition",
                  speed === s
                    ? "bg-[var(--z-accent)] text-[var(--z-accent-ink)]"
                    : "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-hover)]",
                ].join(" ")}
              >
                {s === 1 ? "1x" : `${s}x`}
              </button>
            ))}
          </div>
          <label className="mt-5 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[var(--z-surface-soft)] px-3.5 py-3">
            <span>
              <span className="block text-[13px] font-semibold">
                Autoscroll
              </span>
              <span className="block text-[11px] text-[var(--z-muted)]">
                Jump to the next reel when this one ends
              </span>
            </span>
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => onAutoScroll(e.target.checked)}
              className="h-4 w-4 accent-[var(--z-accent)]"
            />
          </label>
        </div>
        <button
          type="button"
          className="block w-full border-t border-[var(--z-border)] px-4 py-3.5 text-sm font-semibold text-[var(--z-muted)] hover:bg-[var(--z-surface-soft)]"
          onClick={onClose}
        >
          Done
        </button>
      </div>
    </div>
  );
}

function PlayGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-8 w-8 translate-x-0.5"
      fill="currentColor"
    >
      <path d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function MoreDotsIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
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
        active && !like ? "text-[var(--z-accent-text)]" : "",
      ].join(" ")}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/10 backdrop-blur-md transition-transform active:scale-[0.94]">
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
  playing,
}: {
  videoRef: React.MutableRefObject<Map<string, ReelVideoHandle>>;
  id: string;
  active: boolean;
  playing: boolean;
}) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    if (!active) {
      setPct(0);
      return;
    }
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current.get(id);
      if (v) {
        const dur = v.duration();
        if (dur > 0) setPct((v.currentTime() / dur) * 100);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, playing, id, videoRef]);
  return (
    <div className="absolute inset-x-0 top-0 z-30 h-[2px] bg-white/20">
      <div
        className="h-full bg-white transition-[width] duration-75 ease-linear"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
