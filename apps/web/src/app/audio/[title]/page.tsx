"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { AudioPage } from "@/lib/types";
import { cld, CldSize, mediaUrl } from "@/lib/media-url";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { LazyNewPostModal } from "@/components/lazy-modals";
import { useT } from "@/lib/i18n";
import { HeartIcon, MusicIcon } from "@/components/ui/icons";

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

/** "Use this audio": every reel built on one song, plus a one-tap remix entry. */
export default function AudioPageRoute() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AudioPageInner />
    </Suspense>
  );
}

function AudioPageInner() {
  const t = useT();
  const { title: rawParam } = useParams<{ title: string }>();
  const search = useSearchParams();
  const fromReel = search.get("from");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const title = (() => {
    try {
      return decodeURIComponent(rawParam ?? "");
    } catch {
      return rawParam ?? "";
    }
  })();
  const [data, setData] = useState<AudioPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/audio/${encodeURIComponent(title)}`);
      return;
    }
    let alive = true;
    api
      .reelsAudio(title)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : "Could not load this audio");
      });
    return () => {
      alive = false;
    };
  }, [authLoading, user, title, router]);

  useEffect(() => {
    const a = audioRef.current;
    return () => a?.pause();
  }, []);

  function togglePlay() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      a.pause();
      setPlaying(false);
    }
  }

  if (authLoading || (!data && !error)) return <LoadingScreen />;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-6 sm:px-6">
        {error || !data ? (
          <EmptyState
            icon={<EmptyIcon name="search" />}
            title={t("Audio not found")}
            description={error ?? undefined}
          />
        ) : (
          <>
            <header className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!data.audioUrl}
                aria-label={playing ? t("Pause") : t("Play preview")}
                className={`relative grid h-32 w-32 shrink-0 place-items-center rounded-full bg-gradient-to-br from-zinc-900 via-zinc-700 to-zinc-900 shadow-xl ring-4 ring-[var(--z-border,#e5e7eb)] disabled:opacity-60 ${playing ? "animate-[spin_6s_linear_infinite]" : ""}`}
              >
                <span className="absolute inset-3 rounded-full border border-white/10" />
                <span className="absolute inset-7 rounded-full border border-white/10" />
                <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-zinc-900 shadow">
                  {playing ? (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  )}
                </span>
              </button>
              {data.audioUrl ? (
                <audio
                  ref={audioRef}
                  src={mediaUrl(data.audioUrl)}
                  preload="none"
                  loop
                  onEnded={() => setPlaying(false)}
                  onPause={() => setPlaying(false)}
                />
              ) : null}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--z-muted,#6b7280)]">
                  <MusicIcon size={14} aria-hidden />
                  {t("Audio")}
                </p>
                <h1 className="mt-1 break-words text-2xl font-bold">{data.title}</h1>
                {data.artist ? (
                  <p className="mt-0.5 text-base text-[var(--z-muted,#6b7280)]">{data.artist}</p>
                ) : null}
                <p className="mt-2 text-sm text-[var(--z-muted,#6b7280)]">
                  {t("{count} reels", { count: compact(data.reelsCount) })}
                </p>
                {data.originalAuthor ? (
                  <Link
                    href={`/${data.originalAuthor.username}`}
                    className="mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--z-border,#e5e7eb)] px-3 py-1 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Avatar src={data.originalAuthor.avatarUrl} name={data.originalAuthor.username} size="sm" />
                    <span>
                      {t("Original by")} <b>@{data.originalAuthor.username}</b>
                    </span>
                  </Link>
                ) : null}
                <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      audioRef.current?.pause();
                      setComposerOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--z-accent,#2563eb)] px-5 py-2.5 text-sm font-semibold text-white shadow hover:opacity-90"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
                    {t("Use this audio")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(window.location.href)
                        .catch(() => undefined);
                    }}
                    className="rounded-full border border-[var(--z-border,#e5e7eb)] px-4 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    {t("Copy link")}
                  </button>
                </div>
              </div>
            </header>

            <section className="mt-8">
              <h2 className="mb-3 text-sm font-semibold text-[var(--z-muted,#6b7280)]">
                {t("Reels with this audio")}
              </h2>
              {data.items.length === 0 ? (
                <EmptyState
                  icon={<EmptyIcon name="camera" />}
                  title={t("No reels yet")}
                  description={t("Be the first to make a reel with this sound.")}
                />
              ) : (
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  {data.items.map((p) => {
                    const isVideo = (p.mediaType ?? p.media?.[0]?.mediaType) === "VIDEO";
                    const src = cld(p.media?.[0]?.url ?? p.imageUrl, {
                      w: CldSize.grid,
                      poster: isVideo,
                    });
                    const poster = isVideo ? src.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, ".jpg") : src;
                    return (
                      <Link
                        key={p.id}
                        href={`/p/${p.id}`}
                        className="group relative block aspect-[9/16] overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-800"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={poster}
                          alt={p.altText ?? p.caption ?? ""}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                        />
                        {p.id === data.originalPostId ? (
                          <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                            {t("Original")}
                          </span>
                        ) : null}
                        <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-xs font-semibold text-white drop-shadow">
                          <HeartIcon size={12} filled aria-hidden />
                          {compact(p.likesCount ?? 0)}
                        </span>
                        {p.author ? (
                          <span className="absolute bottom-1.5 right-1.5 max-w-[60%] truncate text-[11px] text-white/90 drop-shadow">
                            @{p.author.username}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {data ? (
        <LazyNewPostModal
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          defaultAsReel
          presetAudio={{ audioTitle: data.audioTitle, audioUrl: data.audioUrl }}
          remixOfId={fromReel ?? undefined}
        />
      ) : null}
    </AppShell>
  );
}
