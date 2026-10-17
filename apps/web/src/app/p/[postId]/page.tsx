"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";

export default function PostPage() {
  const router = useRouter();
  const params = useParams<{ postId: string }>();
  const postId = decodeURIComponent(params.postId ?? "");
  const { user, loading: authLoading } = useAuth();
  const [post, setPost] = useState<PostItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      setPost(await api.getPost(postId));
    } catch (err) {
      setPost(null);
      setError(err instanceof ApiError ? err.message : "Could not load post");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/p/${postId}`)}`);
      return;
    }
    void load();
  }, [authLoading, user, router, load, postId]);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening post…" />;
  }

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto w-full max-w-xl px-0 sm:px-4">
        <header className="z-page-header px-3 sm:px-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.push("/");
              }}
              className="z-icon-btn !h-9 !w-9"
              aria-label="Go back"
            >
              ←
            </button>
            <div>
              <h1 className="z-page-title text-lg">Post</h1>
              {post?.author ? (
                <p className="z-page-sub">
                  by{" "}
                  <Link
                    href={`/${post.author.username}`}
                    className="font-medium text-[var(--z-text)] hover:underline"
                  >
                    @{post.author.username}
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {loading ? (
          <p className="px-4 py-12 text-center text-sm text-[var(--z-muted)]">
            Loading post…
          </p>
        ) : error || !post ? (
          <EmptyState
            title="Post unavailable"
            description={error ?? "This post may have been deleted or is private."}
            action={
              <Button variant="secondary" onClick={() => router.push("/")}>
                Back to feed
              </Button>
            }
          />
        ) : (
          <FeedPostCard
            key={post.id}
            post={post}
            onUpdated={setPost}
            onRemoved={() => router.replace(post.author ? `/${post.author.username}` : "/")}
          />
        )}
      </main>
    </AppShell>
  );
}
