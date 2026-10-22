"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/use-media-query";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { StoryTrayGroup } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { useRouter } from "next/navigation";
import { useContextMenu } from "@/components/ui/context-menu";
import { toast } from "@/components/ui/toaster";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LazyNewStoryModal as NewStoryModal,
  LazyStoryViewer as StoryViewer,
} from "@/components/lazy-modals";

const STORIES_KEY = "stories:tray";

export function StoriesTray({
  openCreateSignal = 0,
}: {
  openCreateSignal?: number;
}) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
  const t = useT();
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [addYoursSeed, setAddYoursSeed] = useState<{ rootId: string; prompt: string } | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const reduceMotion = usePrefersReducedMotion();

  const load = useCallback(async () => {
    try {
      setGroups(
        await cachedQuery(STORIES_KEY, () => api.storiesTray(), {
          ttlMs: CacheTTL.stories,
          staleWhileRevalidate: true,
        }),
      );
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const warm = cachePeek<StoryTrayGroup[]>(STORIES_KEY);
    if (warm) {
      setGroups(warm);
      setLoading(false);
    }
    void load();
  }, [load]);

  useEffect(() => {
    if (openCreateSignal > 0) setCreateOpen(true);
  }, [openCreateSignal]);

  // Viewer order matches tray order: you first, then unseen, then seen.
  const ordered = useMemo(() => {
    if (!user) return groups;
    const mine = groups.filter((g) => g.user.id === user.id);
    const rest = groups.filter((g) => g.user.id !== user.id);
    return [
      ...mine,
      ...rest.filter((g) => g.hasUnseen),
      ...rest.filter((g) => !g.hasUnseen),
    ];
  }, [groups, user]);

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    el.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", updateEdges);
    };
  }, [updateEdges]);

  useEffect(() => {
    const id = requestAnimationFrame(updateEdges);
    return () => cancelAnimationFrame(id);
  }, [ordered.length, loading, updateEdges]);

  function scrollTray(dir: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(200, el.clientWidth * 0.8),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  if (!user) return null;

  const own = ordered.find((g) => g.user.id === user.id);
  const others = ordered.filter((g) => g.user.id !== user.id);
  const indexOf = (id: string) => ordered.findIndex((g) => g.user.id === id);
  const unseenCount = others.filter((g) => g.hasUnseen).length;

  return (
    <>
      <div className="relative z-[1] mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
            {t("Stories")}
          </span>
          {unseenCount > 0 ? (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--z-like)]" />
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => {
            if (others[0]) {
              setViewerIndex(indexOf(others[0].user.id));
            } else {
              setCreateOpen(true);
            }
          }}
          className="flex items-center gap-0.5 text-[11px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
        >
          {t("Watch all")}
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>
      </div>

      <div className="group/tray relative z-[1]">
      {edges.left ? (
        <button
          type="button"
          aria-label="Scroll stories left"
          onClick={() => scrollTray(-1)}
          className="z-tray-arrow left-0 hidden md:flex"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
            <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ) : null}
      {edges.right ? (
        <button
          type="button"
          aria-label="Scroll stories right"
          onClick={() => scrollTray(1)}
          className="z-tray-arrow right-0 hidden md:flex"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
            <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ) : null}
      <div
        ref={scrollerRef}
        role="list"
        aria-label={t("Stories")}
        className="flex snap-x items-center gap-4 overflow-x-auto scroll-px-1 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          onClick={() => {
            if (own?.items.length) {
              setViewerIndex(indexOf(user.id));
            } else {
              setCreateOpen(true);
            }
          }}
          role="listitem"
          aria-label={own?.items.length ? t("Your story") : t("Add to your story")}
          className="z-story-chip group flex w-[74px] shrink-0 snap-start flex-col items-center gap-1.5"
        >
          <span
            className={[
              "relative rounded-full transition-transform duration-300 group-hover:scale-105",
              own?.items.length
                ? own.hasUnseen
                  ? "z-aurora-ring"
                  : "z-aurora-ring-seen"
                : "p-0.5",
            ].join(" ")}
          >
            <span className="block overflow-hidden rounded-full bg-[var(--z-surface-soft)] p-0.5">
              <Avatar
                src={user.avatarUrl}
                name={user.fullName || user.username}
                size="md"
                className="!h-16 !w-16"
              />
            </span>
            <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-[image:var(--z-grad-primary)] text-[12px] font-bold text-white ring-2 ring-[var(--z-surface)] shadow-[0_2px_8px_rgba(215,25,33,0.5)]">
              +
            </span>
          </span>
          <span className="max-w-[70px] truncate text-[11px] font-semibold text-[var(--z-text)]">
            {t("Your story")}
          </span>
        </button>

        {loading && others.length === 0
          ? Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="flex w-[74px] shrink-0 flex-col items-center gap-1.5"
              >
                <Skeleton className="h-[68px] w-[68px] !rounded-full" />
                <Skeleton className="h-2.5 w-12" />
              </div>
            ))
          : null}

        {!loading && others.length === 0 ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface-soft)]/50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-[var(--z-text)]">
                {t("Share a moment")}
              </p>
              <p className="mt-0.5 truncate text-[12px] text-[var(--z-muted)]">
                {t("Photos and videos disappear after 24 hours.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="shrink-0 rounded-full border border-[var(--z-border-strong)] bg-[var(--z-surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--z-text)] transition-colors hover:border-[var(--z-accent)] hover:text-[var(--z-accent-text)]"
            >
              {t("Add story")}
            </button>
          </div>
        ) : null}

        {others.map((g) => {
          const idx = indexOf(g.user.id);
          const isCf = g.items.some((i) => i.closeFriendsOnly);
          const ring = g.hasUnseen
            ? isCf
              ? "z-cf-ring"
              : "z-aurora-ring"
            : "z-aurora-ring-seen";
          return (
            <TrayChip
              key={g.user.id}
              username={g.user.username}
              onOpen={() => setViewerIndex(idx)}
              onMuted={() => setGroups((prev) => prev.filter((x) => x.user.id !== g.user.id))}
            >
            <button
              type="button"
              onClick={() => setViewerIndex(idx)}
              role="listitem"
              aria-label={`${g.user.username}'s story${g.hasUnseen ? ", not seen yet" : ""}${isCf ? ", close friends" : ""}`}
              className={[
                "z-story-chip group flex w-[74px] shrink-0 snap-start flex-col items-center gap-1.5",
                g.hasUnseen ? "" : "opacity-80 hover:opacity-100",
              ].join(" ")}
            >
              <span
                className={[
                  ring,
                  "transition-transform duration-300 group-hover:scale-105",
                ].join(" ")}
              >
                <span className="z-aurora-ring-inner">
                  <Avatar
                    src={g.user.avatarUrl}
                    name={g.user.username}
                    size="md"
                    className="!h-[60px] !w-[60px]"
                  />
                </span>
              </span>
              <span
                className={[
                  "max-w-[74px] truncate text-[11px] font-semibold",
                  g.hasUnseen ? "text-[var(--z-text)]" : "text-[var(--z-muted)]",
                ].join(" ")}
              >
                {g.user.username}
              </span>
            </button>
            </TrayChip>
          );
        })}
      </div>
      </div>

      <NewStoryModal
        open={createOpen}
        addYoursSeed={addYoursSeed}
        onClose={() => {
          setCreateOpen(false);
          setAddYoursSeed(null);
        }}
        onCreated={() => {
          setCreateOpen(false);
          setAddYoursSeed(null);
          void load();
        }}
      />
      {viewerIndex !== null ? (
        <StoryViewer
          groups={ordered}
          startGroupIndex={viewerIndex}
          onAddYours={(seed) => {
            setViewerIndex(null);
            setAddYoursSeed(seed);
            setCreateOpen(true);
          }}
          onClose={() => {
            setViewerIndex(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

/** Story chip wrapper with a long-press / right-click menu. */
function TrayChip({
  username,
  onOpen,
  onMuted,
  children,
}: {
  username: string;
  onOpen: () => void;
  onMuted: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const menu = useContextMenu(() => [
    { label: "View story", onSelect: onOpen },
    { label: `Go to @${username}`, onSelect: () => router.push(`/${username}`) },
    { label: "Send message", onSelect: () => router.push(`/messages?to=${encodeURIComponent(username)}`) },
    "separator",
    {
      label: `Mute @${username}’s stories`,
      danger: true,
      onSelect: () => {
        onMuted();
        void api
          .muteUser(username, { muteStories: true })
          .then(() => toast.message(`Muted @${username}’s stories`, 2200))
          .catch(() => toast.error("Couldn’t mute — try again"));
      },
    },
  ]);
  return (
    <div {...menu.bind} className="contents">
      {children}
      {menu.element}
    </div>
  );
}
