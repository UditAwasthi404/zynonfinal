"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { BlendAvatars } from "@/components/blend/blend-avatars";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PostSkeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { ApiError, api, type Friendship } from "@/lib/api";
import { cld } from "@/lib/media-url";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import type { ReactNode } from "react";
import {
  BlendIcon,
  CommentIcon,
  FlameIcon,
  HandsIcon,
  HeartIcon,
  MailIcon,
  PlusIcon,
  WaveIcon,
} from "@/components/ui/icons";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function duration(iso: string, t: ReturnType<typeof useT>) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400_000));
  if (days < 1) return t("today");
  if (days < 30) return t("{n} days", { n: days });
  const months = Math.floor(days / 30);
  if (months < 12) return t("{n} months", { n: months });
  return t("{n} years", { n: Math.floor(months / 12) });
}

const TIMELINE: Record<string, { icon: ReactNode; text: string }> = {
  you_followed: { icon: <PlusIcon size={12} />, text: "You followed @{u}" },
  they_followed: { icon: <WaveIcon size={12} />, text: "@{u} followed you" },
  friends: { icon: <HandsIcon size={12} />, text: "You became friends" },
  first_like_given: { icon: <HeartIcon size={12} filled />, text: "Your first like on their post" },
  first_like_received: { icon: <HeartIcon size={12} filled className="text-amber-400" />, text: "Their first like on your post" },
  first_comment_given: { icon: <CommentIcon size={12} />, text: "Your first comment on their post" },
  first_comment_received: { icon: <CommentIcon size={12} />, text: "Their first comment on your post" },
  first_chat: { icon: <MailIcon size={12} />, text: "You started chatting" },
};

export default function FriendshipPage() {
  const t = useT();
  const router = useRouter();
  const { username } = useParams<{ username: string }>();
  const { user, loading } = useAuth();
  const [data, setData] = useState<Friendship | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/${username}/friendship`);
  }, [loading, user, router, username]);

  useEffect(() => {
    if (!user || !username) return;
    let alive = true;
    api
      .friendship(decodeURIComponent(username))
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : t("Couldn’t load this friendship")));
    return () => {
      alive = false;
    };
  }, [user, username, t]);

  if (loading || !user) return null;

  const startBlend = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const r = await api.inviteBlend(data.user.username);
      if (r.status === "ACTIVE") router.push(`/blend/${r.id}`);
      else {
        toast.success(t("Blend invite sent to @{u}", { u: data.user.username }));
        setData({ ...data, blend: { id: r.id, status: r.status, outgoing: true } });
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("Something went wrong"));
    } finally {
      setBusy(false);
    }
  };

  const c = data?.counts;

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto max-w-xl">
        <Link href={`/${username}`} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--z-muted)] hover:text-[var(--z-text)]">
          ← @{decodeURIComponent(username)}
        </Link>
        {error ? (
          <EmptyState title={t("Friendship unavailable")} description={error} />
        ) : !data || !c ? (
          <PostSkeleton />
        ) : (
          <div className="space-y-6">
            <header className="rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 text-center shadow-[var(--z-shadow-soft)]">
              <div className="flex justify-center">
                <BlendAvatars a={user} b={data.user} />
              </div>
              <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-[var(--z-text)]" data-testid="friendship-title">
                {user.username} & {data.user.username}
              </h1>
              <p className="mt-1 text-sm text-[var(--z-muted)]" data-testid="friendship-since">
                {data.friendsSince
                  ? t("Friends for {d} · since {date}", { d: duration(data.friendsSince, t), date: fmtDate(data.friendsSince) })
                  : data.youFollow
                    ? t("You’ve followed them since {date}", { date: fmtDate(data.youFollowSince!) })
                    : data.followsYou
                      ? t("They’ve followed you since {date}", { date: fmtDate(data.followsYouSince!) })
                      : t("You don’t follow each other yet")}
              </p>
              {data.streak > 1 ? (
                <p className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-orange-500">
                  <FlameIcon size={16} aria-hidden />
                  {t("{n}-day chat streak", { n: data.streak })}
                </p>
              ) : null}
              <div className="mt-4 flex justify-center gap-2">
                <Link href={data.conversationId ? `/messages/${data.conversationId}` : `/messages?to=${encodeURIComponent(data.user.username)}`}>
                  <Button variant="secondary" size="sm">{t("Message")}</Button>
                </Link>
                {data.blend?.status === "ACTIVE" ? (
                  <Link href={`/blend/${data.blend.id}`}>
                    <Button size="sm" className="inline-flex items-center gap-1.5">
                      <BlendIcon size={14} aria-hidden />
                      {t("Open Blend")}
                    </Button>
                  </Link>
                ) : data.blend?.status === "PENDING" ? (
                  data.blend.outgoing ? (
                    <Button size="sm" variant="secondary" disabled>{t("Blend invite sent")}</Button>
                  ) : (
                    <Link href="/blend"><Button size="sm">{t("Accept Blend invite")}</Button></Link>
                  )
                ) : data.youFollow && data.followsYou ? (
                  <Button size="sm" onClick={() => void startBlend()} disabled={busy} data-testid="friendship-blend" className="inline-flex items-center gap-1.5">
                    <BlendIcon size={14} aria-hidden />
                    {t("Start a Blend")}
                  </Button>
                ) : null}
              </div>
            </header>

            <section>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Between you")}</h2>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-[var(--z-border)] bg-[var(--z-border)] sm:grid-cols-3">
                {[
                  [t("Likes you gave"), c.likesGiven],
                  [t("Likes you got"), c.likesReceived],
                  [t("Comments you left"), c.commentsGiven],
                  [t("Comments you got"), c.commentsReceived],
                  [t("Posts together"), c.collabs + c.tagged],
                  [t("Follow in common"), c.commonFollowing],
                ].map(([k, v]) => (
                  <div key={String(k)} className="bg-[var(--z-surface)] px-3 py-3">
                    <p className="text-lg font-semibold text-[var(--z-text)]">{Number(v).toLocaleString()}</p>
                    <p className="text-xs text-[var(--z-muted)]">{k}</p>
                  </div>
                ))}
              </div>
            </section>

            {data.common.length ? (
              <section>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">
                  {t("You both follow")}
                </h2>
                <ul className="flex gap-3 overflow-x-auto pb-1" data-testid="friendship-common">
                  {data.common.map((u) => (
                    <li key={u.id} className="w-16 shrink-0 text-center">
                      <Link href={`/${u.username}`}>
                        <Avatar src={u.avatarUrl} name={u.username} size="md" className="mx-auto" />
                        <p className="mt-1 truncate text-[11px] text-[var(--z-text)]">{u.username}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.timeline.length ? (
              <section>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Your story")}</h2>
                <ol className="relative ml-3 border-l border-[var(--z-border)]" data-testid="friendship-timeline">
                  {data.timeline.map((e, i) => {
                    const m = TIMELINE[e.kind];
                    if (!m) return null;
                    const body = (
                      <>
                        <p className="text-sm text-[var(--z-text)]">{t(m.text, { u: data.user.username })}</p>
                        {e.text ? <p className="line-clamp-1 text-xs text-[var(--z-muted)]">“{e.text}”</p> : null}
                        <p className="text-xs text-[var(--z-muted)]">{fmtDate(e.at)}</p>
                      </>
                    );
                    return (
                      <li key={i} className="mb-4 ml-5">
                        <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--z-surface)] text-xs ring-1 ring-[var(--z-border)]">
                          {m.icon}
                        </span>
                        {e.postId ? <Link href={`/p/${e.postId}`} className="block hover:opacity-80">{body}</Link> : body}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : null}

            <section>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Posts you share")}</h2>
              {data.shared.length === 0 ? (
                <p className="text-sm text-[var(--z-muted)]">{t("Like, comment or post together and it will show up here.")}</p>
              ) : (
                <ul className="grid grid-cols-3 gap-1" data-testid="friendship-shared">
                  {data.shared.map((p) => (
                    <li key={p.id}>
                      <Link href={`/p/${p.id}`} className="relative block aspect-square overflow-hidden rounded-md bg-[var(--z-surface-soft)]">
                        {p.mediaType === "VIDEO" ? (
                          <video src={p.imageUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cld(p.imageUrl, { w: 300 })} alt={p.altText ?? ""} loading="lazy" className="h-full w-full object-cover" />
                        )}
                        <span className="absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[10px] font-semibold text-white">
                          @{p.author?.username}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </AppShell>
  );
}
