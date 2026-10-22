"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { PostItem, PublicProfile } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { onPostUploaded } from "@/providers/upload-queue-provider";
import { Button } from "@/components/ui/button";
import { GridSkeleton, ProfileSkeleton } from "@/components/ui/skeleton";
import { AppShell } from "@/components/layout/app-shell";
import { MusicPreviewPlayer } from "@/components/music/music-preview-player";
import { musicSourceUrl } from "@/components/create/music-search-picker";
import { Avatar } from "./avatar";
import { InviteBadge } from "./invite-badge";
import { useContextMenu } from "@/components/ui/context-menu";
import { toast } from "@/components/ui/toaster";
import { EditProfileModal } from "./edit-profile-modal";
import { FollowListModal } from "./follow-list-modal";
import { HighlightsRow } from "@/components/stories/highlights-row";
import { ProfileChannels } from "@/components/channels/profile-channels";
import { CampusBadges } from "@/components/channels/campus-badges";
import { LazyNewPostModal as NewPostModal } from "@/components/lazy-modals";
import { PostsGrid } from "./posts-grid";
import { HandsIcon, MusicIcon } from "@/components/ui/icons";
import { compactCount } from "@/lib/format";
import { ProfileTabs, type ProfileTab } from "./profile-tabs";
import {
  AuroraShaderCanvas,
  MagneticWrap,
  SpotlightCard,
  Tilt3DCard,
} from "@/components/ui/animmaster/animmaster-effects";

function profileKey(username: string) {
  return `profile:${username.toLowerCase()}`;
}
function profilePostsKey(username: string) {
  return `profile-posts:${username.toLowerCase()}`;
}

export function ProfileView({ username }: { username: string }) {
  const router = useRouter();
  const [profileForMenu, setProfileForMenu] = useState<{ username: string; isOwn: boolean } | null>(null);
  const profileMenu = useContextMenu(() => {
    const p = profileForMenu;
    if (!p) return [];
    const url = `${window.location.origin}/${p.username}`;
    return [
      {
        label: t("Copy profile link"),
        onSelect: () => {
          void navigator.clipboard
            ?.writeText(url)
            .then(() => toast.message(t("Link copied"), 1800))
            .catch(() => toast.error(t("Couldn’t copy link")));
        },
      },
      ...("share" in navigator
        ? [{ label: t("Share profile…"), onSelect: () => void navigator.share({ url, title: `@${p.username}` }).catch(() => {}) }]
        : []),
      {
        label: t("Message"),
        onSelect: () => router.push(`/messages?to=${encodeURIComponent(p.username)}`),
        disabled: p.isOwn,
      },
      ...(p.isOwn ? [{ label: t("Edit profile"), onSelect: () => setEditOpen(true) }] : []),
    ];
  });
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const t = useT();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [listMode, setListMode] = useState<"followers" | "following" | null>(
    null,
  );
  // Tab + lazily loaded Tagged/Saved lists, scoped to the profile being
  // viewed so navigating to another profile starts fresh (no reset effect).
  const [tabState, setTabState] = useState<{ u: string; t: ProfileTab }>({
    u: username,
    t: "posts",
  });
  const tab = tabState.u === username ? tabState.t : "posts";
  const setTab = (t: ProfileTab) => setTabState({ u: username, t });
  const [extraState, setExtraState] = useState<{
    u: string;
    tagged?: PostItem[];
    saved?: PostItem[];
  }>({ u: username });
  const extra = extraState.u === username ? extraState : { u: username };

  const extraLoaded =
    tab === "tagged" || tab === "saved" ? extra[tab] !== undefined : true;

  useEffect(() => {
    if (tab !== "tagged" && tab !== "saved") return;
    if (extraLoaded) return;
    let cancelled = false;
    const req = tab === "tagged" ? api.listTaggedPosts(username) : api.listSavedPosts();
    const put = (list: PostItem[]) => {
      if (cancelled) return;
      setExtraState((prev) =>
        prev.u === username ? { ...prev, [tab]: list } : { u: username, [tab]: list },
      );
    };
    req.then(put).catch(() => put([]));
    return () => {
      cancelled = true;
    };
  }, [tab, extraLoaded, username]);

  const load = useCallback(async () => {
    setError(null);
    try {
      // Profile and posts in parallel (no waterfall). Posts fail for private
      // accounts we can't view — treat that as an empty grid.
      const postsPromise = cachedQuery(
        profilePostsKey(username),
        () => api.listPosts(username),
        { ttlMs: CacheTTL.profilePosts, staleWhileRevalidate: true },
      ).catch(() => null);
      const p = await cachedQuery(
        profileKey(username),
        () => api.getProfile(username),
        { ttlMs: CacheTTL.profile, staleWhileRevalidate: true },
      );
      setProfile(p);
      const list = p.canViewContent ? await postsPromise : null;
      setPosts(list ?? []);
    } catch (err) {
      setProfile(null);
      setPosts([]);
      setError(err instanceof ApiError ? err.message : "Profile not found");
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    const legacyPost = searchParams.get("post");
    if (legacyPost) {
      router.replace(postPath(legacyPost));
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/${encodeURIComponent(username)}`);
      return;
    }
    const warmProfile = cachePeek<PublicProfile>(profileKey(username));
    const warmPosts = cachePeek<PostItem[]>(profilePostsKey(username));
    if (warmProfile) {
      setProfile(warmProfile);
      if (warmPosts) setPosts(warmPosts);
      setLoading(false);
    }
    void load();
  }, [authLoading, user, username, router, load]);

  useEffect(() => {
    return onPostUploaded((post) => {
      if (user && username.toLowerCase() !== user.username.toLowerCase()) return;
      setPosts((prev) => {
        if (prev.some((p) => p.id === post.id)) return prev;
        return [post, ...prev];
      });
      setProfile((prev) =>
        prev ? { ...prev, postsCount: prev.postsCount + 1 } : prev,
      );
    });
  }, [user, username]);

  async function toggleFollow() {
    if (!profile || profile.isOwnProfile || followBusy) return;
    const snapshot = profile;
    setFollowBusy(true);

    if (profile.isFollowing || profile.hasPendingRequest) {
      setProfile({
        ...profile,
        isFollowing: false,
        hasPendingRequest: false,
        followersCount: profile.isFollowing
          ? Math.max(0, profile.followersCount - 1)
          : profile.followersCount,
        canViewContent: profile.isOwnProfile || !profile.isPrivate,
      });
      try {
        await api.unfollow(profile.username);
      } catch {
        setProfile(snapshot);
      } finally {
        setFollowBusy(false);
      }
      return;
    }

    // Optimistic follow — private accounts may become "requested"
    setProfile({
      ...profile,
      isFollowing: !profile.isPrivate,
      hasPendingRequest: profile.isPrivate,
      followersCount: profile.isPrivate
        ? profile.followersCount
        : profile.followersCount + 1,
      // Pending request on a private account does not unlock content yet
      canViewContent: profile.canViewContent,
    });
    try {
      const result = await api.follow(profile.username);
      setProfile({
        ...snapshot,
        isFollowing: result.following,
        hasPendingRequest: result.requested,
        followersCount: result.following
          ? snapshot.followersCount + 1
          : snapshot.followersCount,
        canViewContent:
          snapshot.isOwnProfile ||
          result.following ||
          !snapshot.isPrivate,
      });
    } catch {
      setProfile(snapshot);
    } finally {
      setFollowBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-dvh">
        <ProfileSkeleton />
      </div>
    );
  }

  if (loading && !profile) {
    return (
      <div className="min-h-dvh">
        <ProfileSkeleton />
      </div>
    );
  }

  if (!user) return null;

  if (error || !profile) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 text-center">
        <h1 className="z-page-title">This page isn&apos;t available</h1>
        <p className="z-page-sub mt-2">
          {error ?? t("The link may be broken, or the page was removed.")}
        </p>
        <Link
          href={`/${user.username}`}
          className="mt-6 text-sm font-semibold text-[var(--z-accent-text)]"
        >
          {t("Go to your profile")}
        </Link>
      </div>
    );
  }

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <main className="z-main-wide z-enter pb-20">
        <SpotlightCard className="relative mb-10 overflow-hidden rounded-[var(--z-radius-xl)] border border-[var(--z-border)] bg-[var(--z-surface)] px-6 pb-8 pt-10 shadow-[var(--z-shadow-soft)] sm:px-10 sm:pb-10 sm:pt-12">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden opacity-50"
            style={{
              maskImage: "linear-gradient(to bottom, black 0%, transparent 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 0%, transparent 100%)",
            }}
          >
            <AuroraShaderCanvas intensity={0.7} />
          </div>
          <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:gap-10 md:gap-14">
            <div
              className="shrink-0"
              {...profileMenu.bind}
              onPointerEnter={() => setProfileForMenu({ username: profile.username, isOwn: profile.isOwnProfile })}
              onFocus={() => setProfileForMenu({ username: profile.username, isOwn: profile.isOwnProfile })}
              onPointerDown={(e) => {
                setProfileForMenu({ username: profile.username, isOwn: profile.isOwnProfile });
                profileMenu.bind.onPointerDown(e);
              }}
            >
            <Tilt3DCard maxTilt={7} className="shrink-0">
              {profile.isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="group relative rounded-full p-[3px] focus-visible:outline-none"
                  style={{ background: "var(--z-story-grad)" }}
                  aria-label={t("Update profile photo")}
                  title={t("Update profile photo")}
                >
                  <span className="block rounded-full bg-[var(--z-surface)] p-[2px]">
                    <Avatar
                      src={profile.avatarUrl}
                      name={profile.fullName || profile.username}
                      size="lg"
                    />
                  </span>
                  <span className="absolute inset-[3px] flex items-center justify-center rounded-full bg-black/45 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    {profile.avatarUrl ? t("Change") : t("Add photo")}
                  </span>
                </button>
              ) : (
                <div
                  className="rounded-full p-[3px]"
                  style={{ background: "var(--z-story-grad)" }}
                >
                  <span className="block rounded-full bg-[var(--z-surface)] p-[2px]">
                    <Avatar
                      src={profile.avatarUrl}
                      name={profile.fullName || profile.username}
                      size="lg"
                    />
                  </span>
                </div>
              )}
            </Tilt3DCard>
            </div>
            {profileMenu.element}

            <div className="min-w-0 w-full flex-1 text-center sm:pt-1 sm:text-left">
              <div className="flex flex-col items-center gap-4 sm:items-start md:flex-row md:flex-wrap md:items-center">
                <h1 className="flex items-center gap-2 font-display text-[1.75rem] font-bold tracking-[-0.03em]">
                  {profile.isPrivate ? (
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center text-[var(--z-text)]"
                      title={t("Private account")}
                      aria-label={t("Private account")}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="currentColor"
                        aria-hidden
                      >
                        <path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0v2Z" />
                      </svg>
                    </span>
                  ) : null}
                  {profile.username}
                </h1>
                <div className="flex flex-wrap gap-2">
                  {profile.isOwnProfile ? (
                    <>
                      <Button
                        variant="secondary"
                        className="h-9 px-4 text-sm"
                        onClick={() => setEditOpen(true)}
                      >
                        {t("Edit profile")}
                      </Button>
                      <Button
                        variant="secondary"
                        className="h-9 px-4 text-sm"
                        onClick={() => setNewPostOpen(true)}
                      >
                        {t("New post")}
                      </Button>
                      <Link href="/settings">
                        <Button variant="secondary" className="h-9 px-4 text-sm">
                          {t("Settings")}
                        </Button>
                      </Link>
                    </>
                  ) : (
                    <>
                      <MagneticWrap strength={0.2}>
                        <Button
                          variant={
                            profile.isFollowing || profile.hasPendingRequest
                              ? "secondary"
                              : "primary"
                          }
                          className="h-9 min-w-[110px] px-4 text-sm"
                          disabled={followBusy}
                          onClick={() => void toggleFollow()}
                        >
                          {profile.isFollowing
                            ? t("Following")
                            : profile.hasPendingRequest
                              ? t("Requested")
                              : t("Follow")}
                        </Button>
                      </MagneticWrap>
                      {!profile.isBlockedByViewer ? (
                        <Link
                          href={`/messages?to=${encodeURIComponent(profile.username)}`}
                        >
                          <Button
                            variant="secondary"
                            className="h-9 px-4 text-sm"
                          >
                            {t("Message")}
                          </Button>
                        </Link>
                      ) : null}
                      {!profile.isBlockedByViewer ? (
                        <Link
                          href={`/${encodeURIComponent(profile.username)}/friendship`}
                          aria-label={t("Friendship")}
                          title={t("Friendship")}
                        >
                          <Button
                            variant="secondary"
                            className="h-9 px-3 text-sm"
                            data-testid="friendship-btn"
                          >
                            <HandsIcon size={16} aria-hidden />
                          </Button>
                        </Link>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              <ul className="mt-6 flex justify-center gap-6 text-sm sm:justify-start md:gap-8">
                <li>
                  <span
                      className="block font-display text-lg font-bold leading-none tracking-tight"
                      title={profile.postsCount.toLocaleString()}
                    >
                    {compactCount(profile.postsCount)}
                  </span>
                  <span className="mt-1 block text-xs text-[var(--z-muted)]">
                    {profile.postsCount === 1 ? t("post") : t("posts")}
                  </span>
                </li>
                <li>
                  <button
                    type="button"
                    className="text-left transition-opacity hover:opacity-70"
                    onClick={() => setListMode("followers")}
                  >
                    <span
                      className="block font-display text-lg font-bold leading-none tracking-tight"
                      title={profile.followersCount.toLocaleString()}
                    >
                      {compactCount(profile.followersCount)}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--z-muted)]">
                      {t("followers")}
                    </span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="text-left transition-opacity hover:opacity-70"
                    onClick={() => setListMode("following")}
                  >
                    <span
                      className="block font-display text-lg font-bold leading-none tracking-tight"
                      title={profile.followingCount.toLocaleString()}
                    >
                      {compactCount(profile.followingCount)}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--z-muted)]">
                      {t("following")}
                    </span>
                  </button>
                </li>
              </ul>

              <div className="mt-5 space-y-1 text-sm">
                {profile.fullName ? (
                  <p className="font-semibold">{profile.fullName}</p>
                ) : null}
                {profile.bio ? (
                  <p className="whitespace-pre-wrap leading-relaxed text-[var(--z-text)]">
                    {profile.bio}
                  </p>
                ) : null}
                <CampusBadges username={profile.username} />
                <InviteBadge count={profile.invitesCount} />
              </div>

              {profile.profileMusicVideoId && profile.profileMusicTitle ? (
                <div className="mt-5">
                  <MusicPreviewPlayer
                    track={{
                      title: profile.profileMusicTitle,
                      artist: profile.profileMusicArtist,
                      videoId: profile.profileMusicVideoId,
                      url: musicSourceUrl(profile.profileMusicVideoId),
                      previewUrl: profile.profileMusicUrl,
                    }}
                  />
                </div>
              ) : profile.isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="mt-5 w-full rounded-xl border border-dashed border-[var(--z-border-strong)] px-4 py-3 text-left text-[13px] text-[var(--z-muted)] hover:bg-[var(--z-hover)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <MusicIcon size={16} aria-hidden />
                    {t("Add profile music — search, play, download in your browser")}
                  </span>
                </button>
              ) : null}
              <ProfileChannels
                username={profile.username}
                isOwnProfile={profile.isOwnProfile}
              />
            </div>
          </div>
        </SpotlightCard>

        <div className="pt-1">
          {profile.canViewContent ? (
            <>
              <HighlightsRow
                username={profile.username}
                isOwnProfile={profile.isOwnProfile}
              />
              <ProfileTabs
                tab={tab}
                onChange={setTab}
                showSaved={profile.isOwnProfile}
              />
              <div key={tab} className="z-fade-in" role="tabpanel">
              {tab === "tagged" || tab === "saved" ? (
                extra[tab] === undefined ? (
                  <GridSkeleton />
                ) : (
                  <PostsGrid
                    posts={extra[tab] ?? []}
                    isOwnProfile={profile.isOwnProfile}
                    selectable={false}
                    onDeleted={() => undefined}
                    emptyTitle={tab === "tagged" ? t("No tagged posts") : t("Nothing saved yet")}
                    emptyText={
                      tab === "tagged"
                        ? profile.isOwnProfile
                          ? t("When people tag you in posts, they’ll appear here.")
                          : `Posts @${profile.username} is tagged in will show here.`
                        : t("Tap the bookmark on any post to save it. Only you can see what you’ve saved.")
                    }
                  />
                )
              ) : (
              <PostsGrid
                posts={tab === "reels" ? posts.filter((p) => p.isReel) : posts}
                isOwnProfile={profile.isOwnProfile}
                selectable={tab === "posts"}
                emptyTitle={tab === "reels" ? t("No reels yet") : undefined}
                onDeleted={(id) => {
                  setPosts((prev) => prev.filter((p) => p.id !== id));
                  setProfile((prev) =>
                    prev
                      ? {
                          ...prev,
                          postsCount: Math.max(0, prev.postsCount - 1),
                        }
                      : prev,
                  );
                }}
                onPostUpdated={(next) => {
                  setPosts((prev) =>
                    prev.map((p) => (p.id === next.id ? next : p)),
                  );
                }}
              />
              )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)]">
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0v2Z" />
                </svg>
              </div>
              <p className="z-page-title">{t("This account is private")}</p>
              <p className="z-page-sub mt-2 max-w-xs">
                {t("Follow to see their photos and videos.")}
              </p>
            </div>
          )}
        </div>
      </main>

      <EditProfileModal
        open={editOpen}
        profile={profile}
        onClose={() => setEditOpen(false)}
        onSaved={(nextUsername) => {
          if (nextUsername !== username) {
            router.replace(`/${nextUsername}`);
          } else {
            void load();
          }
        }}
      />
      <NewPostModal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        onQueued={() => setNewPostOpen(false)}
      />
      <FollowListModal
        open={listMode !== null}
        username={profile.username}
        mode={listMode ?? "followers"}
        onClose={() => {
          setListMode(null);
          void load();
        }}
      />
    </AppShell>
  );
}
