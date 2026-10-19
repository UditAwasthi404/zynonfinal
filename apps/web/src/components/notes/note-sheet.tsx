"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { Avatar } from "@/components/profile/avatar";
import { HeartIcon } from "@/components/feed/post-icons";
import { MusicIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster";
import { NoteMusicPlayer } from "@/components/notes/note-music-player";

export type NoteSheetItem = {
  id: string;
  text: string;
  audioTitle?: string | null;
  audioUrl?: string | null;
  expiresAt?: string;
  user: {
    id: string;
    username: string;
    fullName?: string | null;
    avatarUrl: string | null;
  };
  likesCount?: number;
  repliesCount?: number;
  likedByViewer?: boolean;
  isOwn?: boolean;
};

type Props = {
  note: NoteSheetItem;
  viewerId: string;
  onClose: () => void;
  onDeleted?: () => void;
  onUpdated?: (patch: Partial<NoteSheetItem>) => void;
};

/**
 * Note detail sheet — like, reply (DM), music, delete (own).
 */
export function NoteSheet({
  note,
  viewerId,
  onClose,
  onDeleted,
  onUpdated,
}: Props) {
  const router = useRouter();
  const isOwn = note.isOwn ?? note.user.id === viewerId;
  const [liked, setLiked] = useState(Boolean(note.likedByViewer));
  const [likesCount, setLikesCount] = useState(note.likesCount ?? 0);
  const [repliesCount, setRepliesCount] = useState(note.repliesCount ?? 0);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [replies, setReplies] = useState<
    Awaited<ReturnType<typeof api.noteReplies>>["items"]
  >([]);
  const [showReplies, setShowReplies] = useState(false);

  useEffect(() => {
    setLiked(Boolean(note.likedByViewer));
    setLikesCount(note.likesCount ?? 0);
    setRepliesCount(note.repliesCount ?? 0);
  }, [note.id, note.likedByViewer, note.likesCount, note.repliesCount]);

  useEffect(() => {
    if (!isOwn || !showReplies) return;
    void api
      .noteReplies(note.id)
      .then((r) => setReplies(r.items))
      .catch(() => setReplies([]));
  }, [isOwn, showReplies, note.id]);

  async function toggleLike() {
    if (likeBusy || isOwn) return;
    setLikeBusy(true);
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => Math.max(0, c + (next ? 1 : -1)));
    onUpdated?.({
      likedByViewer: next,
      likesCount: Math.max(0, likesCount + (next ? 1 : -1)),
    });
    try {
      const res = next
        ? await api.likeNote(note.id)
        : await api.unlikeNote(note.id);
      setLiked(res.liked);
      setLikesCount(res.likesCount);
      onUpdated?.({ likedByViewer: res.liked, likesCount: res.likesCount });
    } catch {
      setLiked(!next);
      setLikesCount((c) => Math.max(0, c + (next ? -1 : 1)));
      toast.error("Couldn't update like");
    } finally {
      setLikeBusy(false);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (isOwn || replyBusy) return;
    const text = reply.trim();
    if (!text) return;
    setReplyBusy(true);
    try {
      const res = await api.replyToNote(note.id, text);
      setReply("");
      setRepliesCount((c) => c + 1);
      onUpdated?.({ repliesCount: repliesCount + 1 });
      toast.success("Reply sent");
      if (res.conversationId) {
        onClose();
        router.push(`/messages/${res.conversationId}`);
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't send reply",
      );
    } finally {
      setReplyBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        className="relative z-10 flex max-h-[min(90dvh,640px)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)]"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="flex items-center gap-3">
            <Avatar
              src={note.user.avatarUrl}
              name={note.user.username}
              size="md"
              className="!h-11 !w-11 !rounded-full ring-2 ring-[var(--z-accent)]/30"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold tracking-tight">
                @{note.user.username}
              </p>
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--z-accent)]">
                Note
              </p>
            </div>
          </div>

          <p className="mt-4 whitespace-pre-wrap text-[18px] font-medium leading-snug">
            {note.text}
          </p>

          {note.audioUrl ? (
            <NoteMusicPlayer
              noteId={note.id}
              audioUrl={note.audioUrl}
              audioTitle={note.audioTitle}
              active
            />
          ) : note.audioTitle ? (
            <p className="mt-4 flex items-center gap-2 text-[13px] text-[var(--z-muted)]">
              <MusicIcon size={14} />
              {note.audioTitle}
            </p>
          ) : null}

          <div className="mt-4 flex items-center gap-4 text-[13px] text-[var(--z-muted)]">
            {!isOwn ? (
              <button
                type="button"
                disabled={likeBusy}
                onClick={() => void toggleLike()}
                className={[
                  "inline-flex items-center gap-1.5 font-semibold transition",
                  liked ? "text-[var(--z-like)]" : "hover:text-[var(--z-text)]",
                ].join(" ")}
                aria-label={liked ? "Unlike" : "Like"}
              >
                <HeartIcon filled={liked} size={18} />
                {likesCount > 0 ? likesCount : "Like"}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <HeartIcon filled={likesCount > 0} size={18} />
                {likesCount} {likesCount === 1 ? "like" : "likes"}
              </span>
            )}
            {isOwn && repliesCount > 0 ? (
              <button
                type="button"
                className="font-semibold hover:text-[var(--z-text)]"
                onClick={() => setShowReplies((v) => !v)}
              >
                {repliesCount} {repliesCount === 1 ? "reply" : "replies"}
              </button>
            ) : null}
          </div>

          {isOwn && showReplies ? (
            <ul className="mt-4 space-y-3 border-t border-[var(--z-border)] pt-4">
              {replies.length === 0 ? (
                <li className="text-[13px] text-[var(--z-muted)]">
                  No replies yet
                </li>
              ) : (
                replies.map((r) => (
                  <li key={r.id} className="flex gap-2.5">
                    <Avatar
                      src={r.user.avatarUrl}
                      name={r.user.username}
                      size="sm"
                      className="!h-8 !w-8"
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold">
                        @{r.user.username}
                      </p>
                      <p className="text-[13px] leading-snug">{r.text}</p>
                    </div>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-[var(--z-border)] p-3">
          {isOwn ? (
            <div className="flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-xl bg-[var(--z-surface-soft)] py-2.5 text-[13px] font-semibold"
                onClick={onClose}
              >
                Close
              </button>
              <button
                type="button"
                className="flex-1 rounded-xl bg-[var(--z-danger-soft)] py-2.5 text-[13px] font-semibold text-[var(--z-danger)]"
                onClick={() => {
                  void api
                    .deleteNote(note.id)
                    .then(() => {
                      toast.message("Note removed");
                      onDeleted?.();
                      onClose();
                    })
                    .catch(() => toast.error("Couldn't delete note"));
                }}
              >
                Delete
              </button>
            </div>
          ) : (
            <form className="flex items-center gap-2" onSubmit={sendReply}>
              <input
                type="text"
                value={reply}
                maxLength={500}
                placeholder={`Reply to @${note.user.username}…`}
                className="h-11 min-w-0 flex-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 text-sm outline-none focus:border-[var(--z-accent)]"
                onChange={(e) => setReply(e.target.value)}
              />
              <button
                type="button"
                disabled={likeBusy}
                aria-label={liked ? "Unlike" : "Like"}
                onClick={() => void toggleLike()}
                className={[
                  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
                  liked ? "text-[var(--z-like)]" : "text-[var(--z-text)]",
                ].join(" ")}
              >
                <HeartIcon filled={liked} size={22} />
              </button>
              {reply.trim() ? (
                <button
                  type="submit"
                  disabled={replyBusy}
                  className="shrink-0 rounded-full bg-[var(--z-accent)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--z-accent-ink)] disabled:opacity-50"
                >
                  {replyBusy ? "…" : "Send"}
                </button>
              ) : null}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
