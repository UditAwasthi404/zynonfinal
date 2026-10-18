"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { StoryTrayGroup } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { NewStoryModal } from "./new-story-modal";
import { StoryViewer } from "./story-viewer";

const STORIES_KEY = "stories:tray";

export function StoriesTray({
  openCreateSignal = 0,
}: {
  openCreateSignal?: number;
}) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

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

  if (!user) return null;

  const own = groups.find((g) => g.user.id === user.id);
  const others = groups.filter((g) => g.user.id !== user.id);
  const unseenCount = others.filter((g) => g.hasUnseen).length;

  return (
    <>
      <div className="relative z-[1] mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-bold uppercase tracking-wide text-[var(--z-text)]">
            Stories
          </span>
          {unseenCount > 0 ? (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--z-like)]" />
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => {
            const first = others.findIndex((g) => g.hasUnseen);
            if (first >= 0) {
              setViewerIndex(
                groups.findIndex((g) => g.user.id === others[first]!.user.id),
              );
            } else if (others[0]) {
              setViewerIndex(
                groups.findIndex((g) => g.user.id === others[0]!.user.id),
              );
            } else {
              setCreateOpen(true);
            }
          }}
          className="flex items-center gap-0.5 text-[11px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
        >
          Watch all
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>
      </div>

      <div className="relative z-[1] flex items-center gap-4 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => {
            if (own?.items.length) {
              setViewerIndex(groups.findIndex((g) => g.user.id === user.id));
            } else {
              setCreateOpen(true);
            }
          }}
          className="group flex w-[74px] shrink-0 flex-col items-center gap-1.5 focus:outline-none"
        >
          <span className="relative rounded-full p-0.5 transition-transform duration-300 group-hover:scale-105">
            <span className="block overflow-hidden rounded-full bg-[var(--z-surface-soft)] p-0.5">
              <Avatar
                src={user.avatarUrl}
                name={user.fullName || user.username}
                size="md"
                className="!h-16 !w-16"
              />
            </span>
            <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-brand-grad)] text-[12px] font-bold text-white shadow-md">
              +
            </span>
          </span>
          <span className="max-w-[70px] truncate text-[11px] font-semibold text-[var(--z-text)]">
            Your story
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

        {others.map((g) => {
          const idx = groups.findIndex((x) => x.user.id === g.user.id);
          const isCf = g.items.some((i) => i.closeFriendsOnly);
          const ring = g.hasUnseen
            ? isCf
              ? "z-cf-ring"
              : "z-aurora-ring"
            : "z-aurora-ring-seen";
          return (
            <button
              key={g.user.id}
              type="button"
              onClick={() => setViewerIndex(idx)}
              className={[
                "group flex w-[74px] shrink-0 flex-col items-center gap-1.5 focus:outline-none",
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
          );
        })}
      </div>

      <NewStoryModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          void load();
        }}
      />
      {viewerIndex !== null ? (
        <StoryViewer
          groups={groups}
          startGroupIndex={viewerIndex}
          onClose={() => {
            setViewerIndex(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}
