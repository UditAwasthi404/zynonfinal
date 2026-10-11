"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem, PublicProfile } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Avatar } from "./avatar";
import { EditProfileModal } from "./edit-profile-modal";
import { FollowListModal } from "./follow-list-modal";
import { NewPostModal } from "./new-post-modal";
import { PostsGrid } from "./posts-grid";

export function ProfileView({ username }: { username: string }) {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await api.getProfile(username);
      setProfile(p);
      if (p.canViewContent) {
        setPosts(await api.listPosts(username));
      } else {
        setPosts([]);
      }
    } catch (err) {
      setProfile(null);
      setPosts([]);
      setError(err instanceof ApiError ? err.message : "Profile not found");
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/${encodeURIComponent(username)}`);
      return;
    }
    void load();
  }, [authLoading, user, username, router, load]);

  async function toggleFollow() {
    if (!profile || profile.isOwnProfile) return;
    setFollowBusy(true);
    try {
      if (profile.isFollowing || profile.hasPendingRequest) {
        await api.unfollow(profile.username);
        setProfile({
          ...profile,
          isFollowing: false,
          hasPendingRequest: false,
          followersCount: profile.isFollowing
            ? Math.max(0, profile.followersCount - 1)
            : profile.followersCount,
          canViewContent: profile.isOwnProfile || !profile.isPrivate,
        });
      } else {
        const result = await api.follow(profile.username);
        setProfile({
          ...profile,
          isFollowing: result.following,
          hasPendingRequest: result.requested,
          followersCount: result.following
            ? profile.followersCount + 1
            : profile.followersCount,
          canViewContent:
            profile.isOwnProfile ||
            result.following ||
            !profile.isPrivate,
        });
      }
    } catch {
      // leave state
    } finally {
      setFollowBusy(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-[var(--ig-muted)]">
        Loading profile…
      </div>
    );
  }

  if (!user) return null;

  if (error || !profile) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold">Sorry, this page isn&apos;t available.</h1>
        <p className="mt-3 text-sm text-[var(--ig-muted)]">
          {error ?? "The link you followed may be broken, or the page may have been removed."}
        </p>
        <Link
          href={`/${user.username}`}
          className="mt-6 text-sm font-semibold text-[var(--ig-blue)]"
        >
          Go to your profile
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-20 border-b border-[var(--ig-border)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[935px] items-center justify-between px-4">
          <Link
            href={`/${user.username}`}
            className="font-[family-name:var(--font-display)] text-2xl tracking-tight"
          >
            Zynon
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link
              href={`/${user.username}`}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-[var(--ig-text)] hover:bg-[var(--ig-row-hover)]"
            >
              Profile
            </Link>
            <Link
              href="/settings"
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]"
            >
              Settings
            </Link>
            <Link
              href="/accounts"
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]"
            >
              Accounts
            </Link>
            <Button
              variant="ghost"
              className="h-9 px-2.5 text-sm"
              onClick={() => {
                void logout().then(() => {
                  window.location.href = "/login";
                });
              }}
            >
              Log out
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[935px] px-4 pb-16 pt-8 md:px-5">
        <section className="mb-10 flex gap-6 md:gap-20">
          <div className="shrink-0 pl-0 md:pl-8">
            <div className="rounded-full bg-gradient-to-tr from-[#f09433] via-[#e1306c] to-[#833ab4] p-[3px]">
              <div className="rounded-full bg-white p-[3px]">
                <Avatar
                  src={profile.avatarUrl}
                  name={profile.fullName || profile.username}
                  size="lg"
                />
              </div>
            </div>
          </div>

          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
              <h1 className="flex items-center gap-2 text-[22px] font-normal leading-none tracking-tight">
                {profile.isPrivate ? (
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center text-[var(--ig-text)]"
                    title="Private account"
                    aria-label="Private account"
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
                      className="h-8 px-4 text-sm"
                      onClick={() => setEditOpen(true)}
                    >
                      Edit profile
                    </Button>
                    <Button
                      variant="secondary"
                      className="h-8 px-4 text-sm"
                      onClick={() => setNewPostOpen(true)}
                    >
                      New post
                    </Button>
                    <Link href="/settings">
                      <Button variant="secondary" className="h-8 px-4 text-sm">
                        Settings
                      </Button>
                    </Link>
                  </>
                ) : (
                  <Button
                    variant={
                      profile.isFollowing || profile.hasPendingRequest
                        ? "secondary"
                        : "primary"
                    }
                    className="h-8 min-w-[110px] px-4 text-sm"
                    disabled={followBusy}
                    onClick={() => void toggleFollow()}
                  >
                    {profile.isFollowing
                      ? "Following"
                      : profile.hasPendingRequest
                        ? "Requested"
                        : "Follow"}
                  </Button>
                )}
              </div>
            </div>

            <ul className="mt-5 flex gap-6 text-sm md:gap-10">
              <li>
                <span className="font-semibold">{profile.postsCount}</span>{" "}
                <span className="text-[var(--ig-text)]">
                  {profile.postsCount === 1 ? "post" : "posts"}
                </span>
              </li>
              <li>
                <button
                  type="button"
                  className="hover:opacity-70"
                  onClick={() => setListMode("followers")}
                >
                  <span className="font-semibold">{profile.followersCount}</span>{" "}
                  followers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="hover:opacity-70"
                  onClick={() => setListMode("following")}
                >
                  <span className="font-semibold">{profile.followingCount}</span>{" "}
                  following
                </button>
              </li>
            </ul>

            <div className="mt-5 space-y-1 text-sm">
              {profile.fullName ? (
                <p className="font-semibold">{profile.fullName}</p>
              ) : null}
              {profile.bio ? (
                <p className="whitespace-pre-wrap leading-snug">{profile.bio}</p>
              ) : null}
            </div>
          </div>
        </section>

        <div className="border-t border-[var(--ig-border)]">
          {profile.canViewContent ? (
            <>
              <div className="flex justify-center">
                <div className="-mt-px flex items-center gap-1.5 border-t border-[var(--ig-text)] px-3 py-3 text-xs font-semibold tracking-[0.12em] uppercase">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3 w-3"
                    fill="currentColor"
                  >
                    <path d="M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z" />
                  </svg>
                  Posts
                </div>
              </div>
              <PostsGrid
                posts={posts}
                isOwnProfile={profile.isOwnProfile}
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
              />
            </>
          ) : (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[var(--ig-text)]">
                <svg
                  viewBox="0 0 24 24"
                  width="28"
                  height="28"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0v2Z" />
                </svg>
              </div>
              <p className="text-xl font-bold">This account is private</p>
              <p className="mt-2 max-w-sm text-sm text-[var(--ig-muted)]">
                Follow this account to see their photos and videos.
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
        onCreated={(post) => {
          setPosts((prev) => [post, ...prev]);
          setProfile((prev) =>
            prev ? { ...prev, postsCount: prev.postsCount + 1 } : prev,
          );
        }}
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
    </div>
  );
}
