"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { Community, CommunityPost } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { toast } from "@/components/ui/toaster";
import { formatPostTime } from "@/components/feed/comment-tree";
import { useConfirm } from "@/components/ui/use-confirm";
import { CameraIcon, CheckIcon, CloseIcon, GradCapIcon, HeartIcon } from "@/components/ui/icons";

/** A campus community: header, join/leave, and its members-only feed. */
export default function CommunityPage() {
  const { confirm, dialog } = useConfirm();
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<CommunityPost[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/communities/${slug}`);
      return;
    }
    let alive = true;
    api
      .community(slug)
      .then(async (c) => {
        if (!alive) return;
        setCommunity(c);
        if (c.joined) {
          const page = await api.communityPosts(slug);
          if (!alive) return;
          setPosts(page.items);
          setNextCursor(page.nextCursor);
        }
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Could not load community");
      });
    return () => {
      alive = false;
    };
  }, [authLoading, user, router, slug]);

  function pickFile(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  if (authLoading || !user) return <LoadingScreen label="Opening community…" />;

  async function toggleMembership() {
    if (!community || busy) return;
    setBusy(true);
    try {
      if (community.joined) {
        if (!(await confirm({ title: `Leave ${community.name}?`, description: "You can rejoin any time.", confirmLabel: "Leave", tone: "warning" }))) return;
        setCommunity(await api.leaveCommunity(slug));
        setPosts(null);
      } else {
        const c = await api.joinCommunity(slug);
        setCommunity(c);
        const page = await api.communityPosts(slug);
        setPosts(page.items);
        setNextCursor(page.nextCursor);
        toast.success(`Welcome to ${c.name}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if ((!text.trim() && !file) || posting) return;
    setPosting(true);
    try {
      const p = await api.createCommunityPost(slug, { text: text.trim(), file });
      setPosts((prev) => [p, ...(prev ?? [])]);
      setText("");
      pickFile(null);
      setCommunity((c) => (c ? { ...c, postsCount: c.postsCount + 1 } : c));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not post");
    } finally {
      setPosting(false);
    }
  }

  async function like(p: CommunityPost) {
    const on = !p.likedByViewer;
    const patch = (likedByViewer: boolean, likesCount: number) =>
      setPosts((prev) =>
        (prev ?? []).map((x) => (x.id === p.id ? { ...x, likedByViewer, likesCount } : x)),
      );
    patch(on, p.likesCount + (on ? 1 : -1));
    try {
      const res = await api.likeCommunityPost(p.id, on);
      patch(res.liked, res.likesCount);
    } catch {
      patch(p.likedByViewer, p.likesCount);
    }
  }

  async function loadMore() {
    if (!nextCursor) return;
    const page = await api.communityPosts(slug, nextCursor);
    setPosts((prev) => [...(prev ?? []), ...page.items]);
    setNextCursor(page.nextCursor);
  }

  return (
    <AppShell>
      {dialog}
      <main className="z-main z-enter">
        {error ? (
          <EmptyState
            icon={<EmptyIcon name="search" />}
            title="Community not found"
            description={error}
            action={<Link href="/communities" className="text-[13px] font-semibold underline">Browse campuses</Link>}
          />
        ) : !community ? null : (
          <>
            <section className="z-community-hero mb-5 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] p-5">
              <div className="flex items-start gap-4">
                <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--z-surface-soft)] text-[var(--z-muted)]">
                  <GradCapIcon size={28} />
                </span>
                <div className="min-w-0 flex-1">
                  <h1 className="text-[20px] font-bold leading-tight">{community.name}</h1>
                  <p className="mt-0.5 text-[13px] text-[var(--z-muted)]">
                    {community.city ? `${community.city} · ` : ""}
                    {community.membersCount} {community.membersCount === 1 ? "member" : "members"}
                    {community.role === "ADMIN" ? " · you started this" : ""}
                  </p>
                  {community.recentMembers?.length ? (
                    <div className="mt-2 flex -space-x-2">
                      {community.recentMembers.map((m) => (
                        <Link key={m.id} href={`/${m.username}`} className="rounded-full ring-2 ring-[var(--z-surface)]" title={m.username}>
                          <Avatar src={m.avatarUrl} name={m.username} size="sm" className="!h-7 !w-7" />
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void toggleMembership()}
                  disabled={busy}
                  className={[
                    "shrink-0 rounded-xl px-4 py-2 text-[13px] font-bold disabled:opacity-50",
                    community.joined
                      ? "border border-[var(--z-border)] hover:bg-[var(--z-hover)]"
                      : "bg-[var(--z-accent)] text-[var(--z-ink-fg)]",
                  ].join(" ")}
                >
                  {community.joined ? (
                    <span className="inline-flex items-center gap-1">
                      Joined <CheckIcon size={14} aria-hidden />
                    </span>
                  ) : (
                    "Join"
                  )}
                </button>
              </div>
              {community.description ? (
                <p className="mt-3 text-[13px]">{community.description}</p>
              ) : null}
              {community.role === "ADMIN" ? (
                <button
                  type="button"
                  onClick={async () => {
                    if (!(await confirm({ title: `Delete ${community.name}?`, description: "All of its posts will be deleted. This can't be undone.", confirmLabel: "Delete community", tone: "danger" }))) return;
                    void api
                      .deleteCommunity(slug)
                      .then(() => router.replace("/communities"))
                      .catch((err) => toast.error(err instanceof ApiError ? err.message : "Could not delete"));
                  }}
                  className="mt-3 text-[12px] font-semibold text-[var(--z-danger)] hover:underline"
                >
                  Delete community
                </button>
              ) : null}
            </section>

            {!community.joined ? (
              <EmptyState
                icon={<EmptyIcon name="grid" />}
                title="Posts are for members"
                description={`Join ${community.name} to see what your campus is sharing — ${community.postsCount} ${community.postsCount === 1 ? "post" : "posts"} so far.`}
              />
            ) : (
              <>
                <form
                  className="mb-5 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <div className="flex gap-3">
                    <Avatar src={user.avatarUrl ?? null} name={user.username} size="sm" className="!h-9 !w-9 shrink-0" />
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value.slice(0, 2000))}
                      placeholder={`Share with ${community.name}…`}
                      aria-label="Write a community post"
                      rows={2}
                      className="min-h-[44px] flex-1 resize-none bg-transparent py-2 text-[14px] outline-none"
                    />
                  </div>
                  {preview ? (
                    <div className="relative ml-12 mt-2 w-40 overflow-hidden rounded-lg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={preview} alt="" className="h-28 w-40 object-cover" />
                      <button type="button" onClick={() => pickFile(null)}
                        aria-label="Remove photo" className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                        <CloseIcon size={12} />
                      </button>
                    </div>
                  ) : null}
                  <div className="ml-12 mt-2 flex items-center justify-between">
                    <button type="button" onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-[var(--z-muted)] hover:bg-[var(--z-hover)]">
                      <CameraIcon size={16} aria-hidden />
                      Photo
                    </button>
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
                      onChange={(e) => {
                        pickFile(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }} />
                    <button type="submit" disabled={(!text.trim() && !file) || posting}
                      className="rounded-full bg-[var(--z-accent)] px-4 py-1.5 text-[13px] font-bold text-[var(--z-ink-fg)] disabled:opacity-50">
                      {posting ? "Posting…" : "Post"}
                    </button>
                  </div>
                </form>

                {posts === null ? null : posts.length === 0 ? (
                  <EmptyState icon={<EmptyIcon name="camera" />} title="Be the first to post"
                    description="Say hi to your campus — events, notes, lost & found, memes." />
                ) : (
                  <ul className="space-y-3" aria-label="Community posts">
                    {posts.map((p) => (
                      <li key={p.id} className="z-community-post rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] p-4">
                        <div className="flex items-center gap-2.5">
                          <Link href={`/${p.author.username}`}>
                            <Avatar src={p.author.avatarUrl} name={p.author.username} size="sm" className="!h-9 !w-9" />
                          </Link>
                          <div className="min-w-0 flex-1 leading-tight">
                            <Link href={`/${p.author.username}`} className="text-[13px] font-semibold hover:underline">{p.author.username}</Link>
                            <p className="text-[11px] text-[var(--z-muted)]">{formatPostTime(p.createdAt)}</p>
                          </div>
                          {p.canDelete ? (
                            <button type="button" aria-label="Delete post"
                              onClick={async () => {
                                if (!(await confirm({ title: "Delete this post?", description: "This can't be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
                                void api.deleteCommunityPost(p.id).then(() =>
                                  setPosts((prev) => (prev ?? []).filter((x) => x.id !== p.id)),
                                ).catch(() => toast.error("Could not delete"));
                              }}
                              className="rounded-md px-2 py-1 text-[12px] text-[var(--z-muted)] hover:bg-[var(--z-hover)]">
                              Delete
                            </button>
                          ) : null}
                        </div>
                        {p.text ? <p className="mt-2.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{p.text}</p> : null}
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.imageUrl} alt="" loading="lazy" className="mt-2.5 max-h-[480px] w-full rounded-lg object-cover" />
                        ) : null}
                        <button type="button" onClick={() => void like(p)} aria-pressed={p.likedByViewer}
                          aria-label={p.likedByViewer ? "Unlike" : "Like"}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[13px] hover:bg-[var(--z-hover)]">
                          <HeartIcon size={16} filled={p.likedByViewer} aria-hidden className={p.likedByViewer ? "text-[var(--z-like)]" : "text-[var(--z-muted)]"} />
                          <span className="tabular-nums">{p.likesCount}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {nextCursor ? (
                  <button type="button" onClick={() => void loadMore()}
                    className="mx-auto mt-4 block rounded-full border border-[var(--z-border)] px-4 py-2 text-[13px] font-semibold hover:bg-[var(--z-hover)]">
                    Load more
                  </button>
                ) : null}
              </>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
