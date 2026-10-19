"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { BlendAvatars } from "@/components/blend/blend-avatars";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PostSkeleton } from "@/components/ui/skeleton";
import { ApiError, api, type BlendFeed, type BlendReason } from "@/lib/api";
import { cld } from "@/lib/media-url";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import { BlendIcon } from "@/components/ui/icons";

type Kind = "all" | "reels";

function reasonText(r: BlendReason, t: ReturnType<typeof useT>) {
  switch (r.kind) {
    case "both_liked":
      return t("You both liked this");
    case "liked_by":
      return t("Liked by @{u}", { u: r.username });
    case "both_follow":
      return t("You both follow @{u}", { u: r.username });
    case "shared_tag":
      return t("#{tag} — you both like it", { tag: r.tag });
  }
}

export default function BlendFeedPage() {
  const t = useT();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const [kind, setKind] = useState<Kind>("all");
  const [data, setData] = useState<BlendFeed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/blend/${id}`);
  }, [loading, user, router, id]);

  useEffect(() => {
    if (!user || !id) return;
    let alive = true;
    api
      .blendFeed(id, kind)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : t("Couldn’t load this Blend")));
    return () => {
      alive = false;
    };
  }, [user, id, kind, t]);

  if (loading || !user) return null;

  const leave = async () => {
    await api.leaveBlend(id).catch(() => undefined);
    router.replace("/blend");
  };

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto max-w-xl">
        <Link href="/blend" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--z-muted)] hover:text-[var(--z-text)]">
          ← {t("Blend")}
        </Link>
        {error ? (
          <EmptyState title={t("Blend unavailable")} description={error} action={<Button onClick={() => router.push("/blend")}>{t("Back")}</Button>} />
        ) : !data ? (
          <PostSkeleton />
        ) : (
          <>
            <header className="mb-4 overflow-hidden rounded-[22px] bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 p-5 text-white">
              <BlendAvatars a={data.me} b={data.partner} />
              <h1 className="mt-3 text-2xl font-bold leading-tight" data-testid="blend-title">
                {data.me.username} + {data.partner.username}
              </h1>
              <p className="mt-1 text-sm text-white/85">
                {t("{n}% taste match", { n: data.match })} ·{" "}
                {t("Blending since {d}", {
                  d: new Date(data.since).toLocaleDateString(undefined, { day: "numeric", month: "short" }),
                })}
              </p>
              {data.sharedTags.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {data.sharedTags.map((tag) => (
                    <Link key={tag} href={`/tag/${encodeURIComponent(tag)}`} className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                      #{tag}
                    </Link>
                  ))}
                </div>
              ) : null}
            </header>

            <div className="mb-4 flex items-center gap-2" role="tablist">
              {(["all", "reels"] as Kind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kind === k}
                  onClick={() => {
                    if (k === kind) return;
                    setData(null);
                    setKind(k);
                  }}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${kind === k ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]"}`}
                >
                  {k === "all" ? t("Mix") : t("Reels")}
                </button>
              ))}
              <span className="flex-1" />
              <button type="button" onClick={() => setLeaving(true)} className="text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-danger)]">
                {t("Leave Blend")}
              </button>
            </div>

            {data.items.length === 0 ? (
              <EmptyState
                title={t("Your Blend is warming up")}
                description={t("Like posts and follow people — as you both do, your shared feed fills in.")}
              />
            ) : kind === "reels" ? (
              <ul className="grid grid-cols-3 gap-1" data-testid="blend-reels">
                {data.items.map(({ post, reason }) => (
                  <li key={post.id}>
                    <Link href={`/p/${post.id}`} className="relative block aspect-[9/16] overflow-hidden rounded-md bg-black">
                      {post.mediaType === "VIDEO" ? (
                        <video src={post.imageUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cld(post.imageUrl, { w: 300 })} alt="" className="h-full w-full object-cover" loading="lazy" />
                      )}
                      <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1.5 pt-4 text-[10px] font-semibold text-white">
                        {reasonText(reason, t)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="space-y-5" data-testid="blend-feed">
                {data.items.map(({ post, reason }) => (
                  <div key={post.id}>
                    <p className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold text-[var(--z-muted)]">
                      <span aria-hidden className="inline-flex shrink-0 align-middle">
                        <BlendIcon size={14} />
                      </span>{" "}
                      {reasonText(reason, t)}
                    </p>
                    <FeedPostCard post={post} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <ConfirmDialog
        open={leaving}
        title={t("Leave this Blend?")}
        description={t("Your shared feed will disappear for both of you. You can start a new one any time.")}
        confirmLabel={t("Leave")}
        tone="danger"
        onCancel={() => setLeaving(false)}
        onConfirm={() => void leave()}
      />
    </AppShell>
  );
}
