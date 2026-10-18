"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ApiError, api } from "@/lib/api";
import { postAbsoluteUrl } from "@/lib/post-url";
import type { PostItem } from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { MoreIcon } from "./post-icons";

export function PostMenu({
  post,
  onDeleted,
  onArchived,
  onUnfollowed,
  onShare,
  onUpdated,
}: {
  post: PostItem;
  onDeleted?: () => void;
  onArchived?: () => void;
  onUnfollowed?: () => void;
  onShare?: () => void;
  onUpdated?: (post: PostItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isOwn = Boolean(post.isOwn);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function copyLink() {
    const url = postAbsoluteUrl(post.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.copy();
      window.setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 600);
    } catch {
      setError("Could not copy link");
    }
  }

  async function archive() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.archivePost(post.id);
      setOpen(false);
      onArchived?.();
      toast.message("Archived");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.deletePost(post.id);
      setConfirmDelete(false);
      setOpen(false);
      onDeleted?.();
      toast.message("Post deleted");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
      toast.error("Couldn't delete. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function unfollow() {
    if (!post.author || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.unfollow(post.author.username);
      setOpen(false);
      onUnfollowed?.();
      toast.undo(`Unfollowed @${post.author.username}. Undo`, () => {
        void api.follow(post.author!.username).catch(() => undefined);
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not unfollow");
    } finally {
      setBusy(false);
    }
  }

  async function seeFewer() {
    if (!post.author || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.submitFeedFeedback({
        type: "SEE_FEWER",
        postId: post.id,
        authorId: post.author.id,
      });
      setOpen(false);
      onDeleted?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update feed");
    } finally {
      setBusy(false);
    }
  }

  async function notInterested() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.submitFeedFeedback({
        type: "NOT_INTERESTED",
        postId: post.id,
        authorId: post.author?.id,
      });
      setOpen(false);
      onDeleted?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update feed");
    } finally {
      setBusy(false);
    }
  }

  async function report() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.reportContent({
        targetType: post.isReel ? "REEL" : "POST",
        targetId: post.id,
        reason: "OTHER",
      });
      setOpen(false);
      toast.success("Thanks. We'll review this.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not report");
    } finally {
      setBusy(false);
    }
  }

  async function editCaption() {
    if (!isOwn || busy) return;
    const next = window.prompt("Edit caption", post.caption ?? "");
    if (next === null) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updatePost(post.id, { caption: next });
      setOpen(false);
      onUpdated?.(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update");
    } finally {
      setBusy(false);
    }
  }

  async function editAltText() {
    if (!isOwn || busy) return;
    const next = window.prompt(
      "Alt text (for accessibility)",
      post.altText ?? "",
    );
    if (next === null) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updatePost(post.id, {
        altText: next.trim() || null,
      });
      setOpen(false);
      onUpdated?.(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update");
    } finally {
      setBusy(false);
    }
  }

  const sheet =
    open && mounted
      ? createPortal(
          <div className="fixed inset-0 z-[240] flex items-end justify-center sm:items-center sm:p-4">
            <button
              type="button"
              className="absolute inset-0 bg-black/50"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            />
            <div
              role="menu"
              aria-label="Post options"
              className="relative z-10 w-full max-w-md overflow-hidden rounded-t-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] sm:rounded-[var(--z-radius)]"
            >
              <div className="flex justify-center pt-3 sm:hidden" aria-hidden>
                <span className="h-1 w-10 rounded-full bg-[var(--z-border)]" />
              </div>

              <SectionLabel>Share</SectionLabel>
              {onShare ? (
                <SheetItem
                  onClick={() => {
                    setOpen(false);
                    onShare();
                  }}
                >
                  Share to…
                </SheetItem>
              ) : null}
              <SheetItem onClick={() => void copyLink()}>
                {copied ? "Link copied" : "Copy link"}
              </SheetItem>

              <SectionLabel>Manage</SectionLabel>
              {isOwn ? (
                <>
                  <SheetItem onClick={() => void editCaption()} disabled={busy}>
                    Edit caption
                  </SheetItem>
                  <SheetItem onClick={() => void editAltText()} disabled={busy}>
                    Edit alt text
                  </SheetItem>
                  <SheetItem onClick={() => void archive()} disabled={busy}>
                    Archive
                  </SheetItem>
                </>
              ) : post.author ? (
                <>
                  <SheetItem onClick={() => void notInterested()} disabled={busy}>
                    Not interested
                  </SheetItem>
                  <SheetItem onClick={() => void seeFewer()} disabled={busy}>
                    See fewer from @{post.author.username}
                  </SheetItem>
                  <SheetItem onClick={() => void unfollow()} disabled={busy}>
                    Unfollow @{post.author.username}
                  </SheetItem>
                </>
              ) : (
                <SheetItem onClick={() => void notInterested()} disabled={busy}>
                  Not interested
                </SheetItem>
              )}

              {!isOwn ? (
                <>
                  <SectionLabel>Report</SectionLabel>
                  <SheetItem danger onClick={() => void report()} disabled={busy}>
                    Report
                  </SheetItem>
                </>
              ) : (
                <>
                  <div className="mx-4 my-1 border-t border-[var(--z-border)]" />
                  <SheetItem
                    danger
                    onClick={() => setConfirmDelete(true)}
                    disabled={busy}
                  >
                    Delete
                  </SheetItem>
                </>
              )}

              <SheetItem onClick={() => setOpen(false)}>Cancel</SheetItem>
              {error ? (
                <p className="border-t border-[var(--z-border)] px-4 py-3 text-center text-xs text-[var(--z-danger)]">
                  {error}
                </p>
              ) : null}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        aria-label="More options"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="More options"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setError(null);
          setOpen(true);
        }}
        className="relative z-20 -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--z-text)] transition-[transform,background-color] duration-[var(--z-dur-press)] hover:bg-[var(--z-hover)] active:scale-[0.97]"
      >
        <MoreIcon />
      </button>
      {sheet}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this post?"
        description="This can’t be undone. The post will be removed from your profile and the feed."
        confirmLabel="Delete"
        cancelLabel="Keep post"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-4 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
      {children}
    </p>
  );
}

function SheetItem({
  children,
  onClick,
  danger,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={[
        "block w-full px-4 py-3.5 text-center text-[15px] font-semibold disabled:opacity-50",
        danger
          ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
          : "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
