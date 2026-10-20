"use client";

import { useT } from "@/lib/i18n";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { postAbsoluteUrl } from "@/lib/post-url";
import type { PostItem } from "@/lib/types";
import { ConfirmDialog, PromptDialog } from "@/components/ui/confirm-dialog";
import { BottomSheet, SheetItem, SheetSection } from "@/components/ui/bottom-sheet";
import { toast } from "@/components/ui/toaster";
import { MoreIcon } from "./post-icons";
import { CommunityNotesSheet } from "./community-notes";
import { useAuth } from "@/providers/auth-provider";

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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeaveCollab, setConfirmLeaveCollab] = useState(false);
  const [editCaptionOpen, setEditCaptionOpen] = useState(false);
  const [editAltOpen, setEditAltOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const isOwn = Boolean(post.isOwn);
  const { user } = useAuth();
  const t = useT();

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
      setError(t("Could not copy link"));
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
      toast.message(t("Archived"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not archive"));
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
      toast.message(t("Post deleted"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not delete"));
      toast.error(t("Couldn't delete. Try again."));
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
      toast.success(t("Thanks. We'll review this."));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not report"));
    } finally {
      setBusy(false);
    }
  }

  async function submitEditCaption(next: string) {
    if (!isOwn || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updatePost(post.id, { caption: next });
      setEditCaptionOpen(false);
      setOpen(false);
      onUpdated?.(updated);
      toast.message(t("Caption updated"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not update"));
    } finally {
      setBusy(false);
    }
  }

  async function submitEditAltText(next: string) {
    if (!isOwn || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updatePost(post.id, {
        altText: next.trim() || null,
      });
      setEditAltOpen(false);
      setOpen(false);
      onUpdated?.(updated);
      toast.message(t("Alt text saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not update"));
    } finally {
      setBusy(false);
    }
  }

  async function leaveCollab() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.respondCollab(post.id, false);
      setConfirmLeaveCollab(false);
      setOpen(false);
      onUpdated?.({
        ...post,
        isCollaborator: false,
        collaborators: (post.collaborators ?? []).filter(
          (c) => c.id !== user?.id,
        ),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not update"));
    } finally {
      setBusy(false);
    }
  }

  const sheet = (
    <BottomSheet open={open} onClose={() => setOpen(false)} label={t("Post options")} role="menu">

              <SheetSection>{t("Share")}</SheetSection>
              {onShare ? (
                <SheetItem
                  onClick={() => {
                    setOpen(false);
                    onShare();
                  }}
                >
                  {t("Share to…")}
                </SheetItem>
              ) : null}
              <SheetItem onClick={() => void copyLink()}>
                {copied ? t("Link copied") : t("Copy link")}
              </SheetItem>

              <SheetSection>{t("Manage")}</SheetSection>
              <SheetItem
                onClick={() => {
                  setOpen(false);
                  setNotesOpen(true);
                }}
              >
                {t("Community notes")}
              </SheetItem>
              {post.isCollaborator ? (
                <SheetItem
                  onClick={() => {
                    setOpen(false);
                    setConfirmLeaveCollab(true);
                  }}
                  disabled={busy}
                >
                  {t("Remove me as collaborator")}
                </SheetItem>
              ) : null}
              {isOwn ? (
                <>
                  <SheetItem
                    onClick={() => {
                      setOpen(false);
                      setEditCaptionOpen(true);
                    }}
                    disabled={busy}
                  >
                    {t("Edit caption")}
                  </SheetItem>
                  <SheetItem
                    onClick={() => {
                      setOpen(false);
                      setEditAltOpen(true);
                    }}
                    disabled={busy}
                  >
                    {t("Edit alt text")}
                  </SheetItem>
                  <SheetItem onClick={() => void archive()} disabled={busy}>
                    {t("Archive")}
                  </SheetItem>
                </>
              ) : post.author ? (
                <>
                  <SheetItem onClick={() => void notInterested()} disabled={busy}>
                    {t("Not interested")}
                  </SheetItem>
                  <SheetItem onClick={() => void seeFewer()} disabled={busy}>
                    {t("See fewer from @{username}", { username: post.author.username })}
                  </SheetItem>
                  <SheetItem onClick={() => void unfollow()} disabled={busy}>
                    {t("Unfollow @{username}", { username: post.author.username })}
                  </SheetItem>
                </>
              ) : (
                <SheetItem onClick={() => void notInterested()} disabled={busy}>
                  {t("Not interested")}
                </SheetItem>
              )}

              {!isOwn ? (
                <>
                  <SheetSection>{t("Report")}</SheetSection>
                  <SheetItem danger onClick={() => void report()} disabled={busy}>
                    {t("Report")}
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
                    {t("Delete")}
                  </SheetItem>
                </>
              )}

              <SheetItem onClick={() => setOpen(false)}>{t("Cancel")}</SheetItem>
              {error ? (
                <p className="border-t border-[var(--z-border)] px-4 py-3 text-center text-xs text-[var(--z-danger)]">
                  {error}
                </p>
              ) : null}
    </BottomSheet>
  );

  return (
    <>
      <button
        type="button"
        aria-label={t("More options")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t("More options")}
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
      {notesOpen ? (
        <CommunityNotesSheet postId={post.id} open={notesOpen} onClose={() => setNotesOpen(false)} />
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        title={t("Delete this post?")}
        description={t("This can’t be undone. The post will be removed from your profile and the feed.")}
        contextPreview={
          post.caption ? (
            <span className="line-clamp-2">{post.caption}</span>
          ) : undefined
        }
        confirmLabel={t("Delete")}
        cancelLabel={t("Keep post")}
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
      <ConfirmDialog
        open={confirmLeaveCollab}
        title={t("Remove yourself as a collaborator?")}
        description={t("The post will no longer appear on your profile grid.")}
        confirmLabel={t("Remove")}
        cancelLabel={t("Cancel")}
        tone="warning"
        busy={busy}
        onCancel={() => setConfirmLeaveCollab(false)}
        onConfirm={() => void leaveCollab()}
      />
      <PromptDialog
        open={editCaptionOpen}
        title={t("Edit caption")}
        initialValue={post.caption ?? ""}
        placeholder={t("Write a caption…")}
        multiline
        maxLength={2200}
        allowEmpty
        busy={busy}
        confirmLabel={t("Save")}
        cancelLabel={t("Cancel")}
        onCancel={() => setEditCaptionOpen(false)}
        onConfirm={(val) => void submitEditCaption(val)}
      />
      <PromptDialog
        open={editAltOpen}
        title={t("Edit alt text")}
        description={t("Describe this media for screen readers and accessibility.")}
        initialValue={post.altText ?? ""}
        placeholder={t("Describe what is in the photo…")}
        multiline
        maxLength={500}
        allowEmpty
        busy={busy}
        confirmLabel={t("Save")}
        cancelLabel={t("Cancel")}
        onCancel={() => setEditAltOpen(false)}
        onConfirm={(val) => void submitEditAltText(val)}
      />
    </>
  );
}
