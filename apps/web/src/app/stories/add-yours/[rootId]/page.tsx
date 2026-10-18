"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { AddYoursChain, StoryTrayGroup } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { GridSkeleton } from "@/components/ui/skeleton";
import { LoadingScreen } from "@/components/ui/loading-screen";
import {
  LazyNewStoryModal as NewStoryModal,
  LazyStoryViewer as StoryViewer,
} from "@/components/lazy-modals";

/** "Add Yours" chain: the prompt, who started it, and everyone's responses. */
export default function AddYoursChainPage() {
  const { rootId } = useParams<{ rootId: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [chain, setChain] = useState<AddYoursChain | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setChain(await api.addYoursChain(rootId));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load chain");
    }
  }, [rootId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/stories/add-yours/${rootId}`);
      return;
    }
    let alive = true;
    api
      .addYoursChain(rootId)
      .then((c) => {
        if (alive) setChain(c);
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Could not load chain");
      });
    return () => {
      alive = false;
    };
  }, [authLoading, user, router, rootId]);

  // One viewer group per story so tapping a tile opens exactly that story.
  const groups: StoryTrayGroup[] = useMemo(
    () =>
      (chain?.items ?? []).map((s) => ({
        user: s.user,
        items: [s],
        hasUnseen: false,
      })) as StoryTrayGroup[],
    [chain],
  );

  if (authLoading || !user) return <LoadingScreen label="Opening Add Yours…" />;

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--z-muted)]">
              Add Yours
            </p>
            <h1 className="z-page-title break-words">
              {chain?.prompt ?? (error ? "Chain unavailable" : "…")}
            </h1>
            {chain ? (
              <p className="z-page-sub">
                {chain.startedBy ? (
                  <>
                    Started by{" "}
                    <Link href={`/${chain.startedBy.username}`} className="font-semibold text-[var(--z-text)] hover:underline">
                      @{chain.startedBy.username}
                    </Link>{" "}
                    ·{" "}
                  </>
                ) : null}
                {chain.total} {chain.total === 1 ? "story" : "stories"}
              </p>
            ) : null}
          </div>
          {chain ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="z-addyours-cta shrink-0 rounded-xl bg-[var(--z-accent)] px-4 py-2 text-[13px] font-bold text-[var(--z-ink-fg)]"
            >
              ＋ Add yours
            </button>
          ) : null}
        </header>

        {error ? (
          <EmptyState
            icon={<EmptyIcon name="camera" />}
            title="This chain isn’t available"
            description={error}
          />
        ) : !chain ? (
          <GridSkeleton />
        ) : chain.items.length === 0 ? (
          <EmptyState
            icon={<EmptyIcon name="camera" />}
            title="No live stories in this chain"
            description="Stories in the chain have expired. Add yours to keep it going."
          />
        ) : (
          <ul className="grid grid-cols-3 gap-1 sm:gap-2" aria-label="Stories in this chain">
            {chain.items.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setViewerIndex(i)}
                  aria-label={`${s.user.username}'s story`}
                  className="group relative block aspect-[9/16] w-full overflow-hidden rounded-lg bg-[var(--z-surface-soft)]"
                >
                  {s.mediaType === "VIDEO" ? (
                    <video src={s.imageUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  )}
                  <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6">
                    <Avatar src={s.user.avatarUrl} name={s.user.username} size="sm" className="!h-6 !w-6" />
                    <span className="truncate text-[11px] font-semibold text-white">{s.user.username}</span>
                  </span>
                  {chain.startedBy && s.user.id === chain.startedBy.id && s.id === chain.rootId ? (
                    <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
                      Started it
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <NewStoryModal
        open={createOpen}
        addYoursSeed={chain ? { rootId: chain.rootId, prompt: chain.prompt } : null}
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
          onAddYours={() => {
            setViewerIndex(null);
            setCreateOpen(true);
          }}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </AppShell>
  );
}
