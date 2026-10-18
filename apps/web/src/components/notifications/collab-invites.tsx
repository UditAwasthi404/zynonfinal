"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CollabInvite } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { toast } from "@/components/ui/toaster";
import { isVideoMedia } from "@/lib/media-kind";

/**
 * Pending collaboration invites ("@a invited you to collaborate"). Accepting
 * puts the post on your profile with an "A and B" byline and shows it to
 * your followers too.
 */
export function CollabInvites() {
  const [invites, setInvites] = useState<CollabInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .listCollabInvites()
      .then((rows) => {
        if (alive) setInvites(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function respond(inv: CollabInvite, accept: boolean) {
    setBusy(inv.postId);
    try {
      await api.respondCollab(inv.postId, accept);
      setInvites((prev) => prev.filter((i) => i.id !== inv.id));
      toast.success(
        accept ? "You're now a collaborator — it's on your profile" : "Invite declined",
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not respond");
    } finally {
      setBusy(null);
    }
  }

  if (!invites.length) return null;

  return (
    <section aria-label="Collaboration invites" className="mb-5">
      <h2 className="mb-2 px-1 text-[15px] font-bold">
        Collaboration invites
        <span className="ml-2 rounded-full bg-[var(--z-accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--z-ink-fg)]">
          {invites.length}
        </span>
      </h2>
      <ul className="overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]">
        {invites.map((inv) => {
          const host = inv.post.user;
          const video = isVideoMedia(undefined, inv.post.imageUrl);
          return (
            <li
              key={inv.id}
              className="z-collab-invite flex items-center gap-3 border-b border-[var(--z-border)] px-4 py-3 last:border-b-0"
            >
              <Link href={`/${host.username}`} className="shrink-0">
                <Avatar src={host.avatarUrl} name={host.fullName || host.username} size="sm" />
              </Link>
              <div className="min-w-0 flex-1 text-[13px] leading-snug">
                <p>
                  <Link href={`/${host.username}`} className="font-semibold hover:underline">
                    {host.username}
                  </Link>{" "}
                  invited you to collaborate on a post.
                </p>
                {inv.post.caption ? (
                  <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--z-muted)]">
                    {inv.post.caption}
                  </p>
                ) : null}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={busy === inv.postId}
                    onClick={() => void respond(inv, true)}
                    className="rounded-lg bg-[var(--z-accent)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy === inv.postId}
                    onClick={() => void respond(inv, false)}
                    className="rounded-lg border border-[var(--z-border)] px-3.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--z-hover)] disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </div>
              <Link
                href={`/p/${inv.postId}`}
                aria-label="View post"
                className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[var(--z-surface-soft)]"
              >
                {video ? (
                  <video src={inv.post.imageUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={inv.post.imageUrl} alt="" className="h-full w-full object-cover" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
