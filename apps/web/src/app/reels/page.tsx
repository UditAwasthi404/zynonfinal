"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { MediaFrame } from "@/components/media/media-frame";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/loading-screen";

type Rail = "foryou" | "following";

export default function ReelsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [rail, setRail] = useState<Rail>("foryou");
  const [items, setItems] = useState<PostItem[]>([]);
  const [index, setIndex] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusStop, setFocusStop] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (mode: Rail, reset: boolean) => {
      setLoading(true);
      setError(null);
      try {
        const page =
          mode === "following"
            ? await api.getReelsFollowing({
                cursor: reset ? undefined : cursor ?? undefined,
              })
            : await api.getReelsForYou({
                cursor: reset ? undefined : cursor ?? undefined,
              });
        setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        if (reset) setIndex(0);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load reels");
      } finally {
        setLoading(false);
      }
    },
    [cursor],
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/reels");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    setCursor(null);
    void load(rail, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, rail]);

  const current = items[index];

  useEffect(() => {
    if (!current || focusStop) return;
    void api.recordReelWatch(current.id).then((r) => {
      if (r.focusStop) setFocusStop(true);
    });
  }, [current?.id, focusStop]);

  function goNext() {
    if (focusStop) return;
    if (index < items.length - 1) {
      setIndex((i) => i + 1);
      return;
    }
    if (cursor) void load(rail, false).then(() => setIndex((i) => i + 1));
  }

  function goPrev() {
    setIndex((i) => Math.max(0, i - 1));
  }

  if (authLoading || !user) return <LoadingScreen label="Opening Reels…" />;

  return (
    <AppShell>
      <main className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-lg flex-col px-3 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(
              [
                ["foryou", "For You"],
                ["following", "Following"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRail(id)}
                className={[
                  "rounded-full px-3 py-1.5 text-xs font-semibold",
                  rail === id
                    ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                    : "border border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
          <Link
            href="/settings/content-preferences"
            className="text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-accent)]"
          >
            Focus
          </Link>
        </div>

        {error ? (
          <p className="text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {focusStop ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="font-display text-xl font-semibold">Focus stop</p>
            <p className="text-sm text-[var(--z-muted)]">
              You’ve hit your Reels limit for this hour.
            </p>
            <Button onClick={() => setFocusStop(false)}>Continue anyway</Button>
          </div>
        ) : loading && !current ? (
          <LoadingScreen label="Loading reels…" />
        ) : !current ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <p className="font-display text-lg font-semibold">No reels yet</p>
            <p className="text-sm text-[var(--z-muted)]">
              Share a video as a Reel from New post (mark as Reel).
            </p>
          </div>
        ) : (
          <div className="relative flex min-h-[70dvh] flex-1 flex-col overflow-hidden rounded-[var(--z-radius-lg)] bg-black">
            <MediaFrame
              key={current.id}
              src={current.imageUrl}
              mediaType={current.mediaType ?? "VIDEO"}
              alt={current.caption ?? "Reel"}
              mode="story"
              autoPlay
              muted
              loop
              className="h-full w-full object-contain"
            />
            <button
              type="button"
              className="absolute inset-y-0 left-0 w-1/3"
              aria-label="Previous"
              onClick={goPrev}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 w-1/3"
              aria-label="Next"
              onClick={goNext}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-16 text-white">
              {current.author ? (
                <Link
                  href={`/${current.author.username}`}
                  className="pointer-events-auto mb-2 flex items-center gap-2"
                >
                  <Avatar
                    src={current.author.avatarUrl}
                    name={current.author.username}
                    size="sm"
                  />
                  <span className="text-sm font-semibold">
                    @{current.author.username}
                  </span>
                </Link>
              ) : null}
              {current.remixOfId ? (
                <p className="mb-1 text-xs text-white/70">Remix · credit chain</p>
              ) : null}
              {current.audioTitle ? (
                <p className="mb-1 text-xs text-white/80">♪ {current.audioTitle}</p>
              ) : null}
              {current.caption ? (
                <p className="text-sm leading-snug">{current.caption}</p>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}
