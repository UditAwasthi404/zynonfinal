"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { StoryTrayGroup } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { NewStoryModal } from "./new-story-modal";
import { StoryViewer } from "./story-viewer";

const STORIES_KEY = "stories:tray";

export function StoriesTray() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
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
      /* ignore tray errors on feed */
    }
  }, []);

  useEffect(() => {
    const warm = cachePeek<StoryTrayGroup[]>(STORIES_KEY);
    if (warm) setGroups(warm);
    void load();
  }, [load]);

  if (!user) return null;

  const own = groups.find((g) => g.user.id === user.id);
  const others = groups.filter((g) => g.user.id !== user.id);

  return (
    <>
      <div className="mb-6 flex gap-4 overflow-x-auto pb-1 z-enter [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => {
            if (own?.items.length) {
              setViewerIndex(groups.findIndex((g) => g.user.id === user.id));
            } else {
              setCreateOpen(true);
            }
          }}
          className="flex w-[72px] shrink-0 flex-col items-center gap-1.5"
        >
          <span
            className={[
              "rounded-full p-[2px]",
              own?.hasUnseen ? "bg-[var(--z-accent)]" : "bg-[var(--z-border)]",
            ].join(" ")}
          >
            <span className="relative block rounded-full bg-[var(--z-surface)] p-[2px]">
              <Avatar
                src={user.avatarUrl}
                name={user.fullName || user.username}
                size="md"
                className="!h-14 !w-14"
              />
              {!own ? (
                <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent)] text-xs font-bold text-[var(--z-ink-fg)] ring-2 ring-[var(--z-surface)]">
                  +
                </span>
              ) : null}
            </span>
          </span>
          <span className="w-full truncate text-center text-[12px] text-[var(--z-muted)]">
            Your story
          </span>
        </button>

        {own?.items.length ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex w-[72px] shrink-0 flex-col items-center gap-1.5"
            title="Add to story"
          >
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full border border-dashed border-[var(--z-border)] text-xl text-[var(--z-muted)]">
              +
            </span>
            <span className="w-full truncate text-center text-[12px] text-[var(--z-muted)]">
              Add
            </span>
          </button>
        ) : null}

        {others.map((g) => {
          const idx = groups.findIndex((x) => x.user.id === g.user.id);
          return (
            <button
              key={g.user.id}
              type="button"
              onClick={() => setViewerIndex(idx)}
              className="flex w-[72px] shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className={[
                  "rounded-full p-[2px]",
                  g.hasUnseen ? "bg-[var(--z-accent)]" : "bg-[var(--z-border)]",
                ].join(" ")}
              >
                <span className="block rounded-full bg-[var(--z-surface)] p-[2px]">
                  <Avatar
                    src={g.user.avatarUrl}
                    name={g.user.fullName || g.user.username}
                    size="md"
                    className="!h-14 !w-14"
                  />
                </span>
              </span>
              <span className="w-full truncate text-center text-[12px] text-[var(--z-muted)]">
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
