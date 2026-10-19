"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { NoteComposer } from "@/components/notes/note-composer";
import { NoteMusicPlayer } from "@/components/notes/note-music-player";
import { MusicIcon } from "@/components/ui/icons";

type Note = Awaited<ReturnType<typeof api.notesTray>>[number];

/**
 * Instagram-style Notes row for the DM inbox — bubbles over avatars,
 * scrolled horizontally above the conversation list.
 */
export function InboxNotesWidget() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [selected, setSelected] = useState<Note | null>(null);

  const load = useCallback(() => {
    void api
      .notesTray()
      .then(setNotes)
      .catch(() => setNotes([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!user) return null;

  return (
    <section className="shrink-0 border-b border-[var(--z-border)] px-3 py-3" aria-label="Notes">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[12px] font-semibold text-[var(--z-text)]">Notes</p>
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="text-[12px] font-semibold text-[var(--z-accent)]"
        >
          New
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 pt-5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="flex w-[64px] shrink-0 flex-col items-center gap-1"
          aria-label="Leave a note"
        >
          <span className="relative flex h-[56px] w-[64px] items-end justify-center">
            <Avatar
              src={user.avatarUrl}
              name={user.username}
              size="md"
              className="!h-12 !w-12 !rounded-full ring-2 ring-[var(--z-border)]"
            />
            <span className="absolute left-1/2 bottom-[calc(100%-6px)] z-10 w-[70px] -translate-x-1/2 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] px-1.5 py-1 text-center text-[10px] font-semibold leading-tight text-[var(--z-muted)] shadow-[var(--z-shadow-soft)]">
              Leave a note
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--z-accent)] text-[10px] font-bold text-[var(--z-accent-ink)] ring-2 ring-[var(--z-surface)]">
              +
            </span>
          </span>
          <span className="w-full truncate text-center text-[11px] text-[var(--z-muted)]">
            Your note
          </span>
        </button>

        {notes.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => setSelected(n)}
            className="flex w-[64px] shrink-0 flex-col items-center gap-1"
          >
            <span className="relative flex h-[56px] w-[64px] items-end justify-center">
              <Avatar
                src={n.user.avatarUrl}
                name={n.user.username}
                size="md"
                className="!h-12 !w-12 !rounded-full ring-2 ring-[var(--z-border)]"
              />
              <span className="absolute left-1/2 bottom-[calc(100%-6px)] z-10 max-h-[40px] w-[72px] -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] px-1.5 py-1 text-center text-[10px] font-semibold leading-tight shadow-[var(--z-shadow-soft)] line-clamp-2">
                {n.text}
              </span>
              {n.audioUrl || n.audioTitle ? (
                <span className="absolute -right-0.5 bottom-0 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-accent-ink)] ring-2 ring-[var(--z-surface)]">
                  <MusicIcon size={8} />
                </span>
              ) : null}
            </span>
            <span className="w-full truncate text-center text-[11px] text-[var(--z-muted)]">
              {n.user.username === user.username ? "You" : n.user.username}
            </span>
          </button>
        ))}
      </div>

      <NoteComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onCreated={load}
      />

      {selected ? (
        <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close"
            onClick={() => setSelected(null)}
          />
          <div
            role="dialog"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)]"
          >
            <div className="flex items-center gap-3">
              <Avatar
                src={selected.user.avatarUrl}
                name={selected.user.username}
                size="md"
                className="!h-10 !w-10 !rounded-full"
              />
              <div>
                <p className="font-semibold">@{selected.user.username}</p>
                <p className="text-[11px] text-[var(--z-muted)]">Note</p>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-[16px] leading-snug">
              {selected.text}
            </p>
            {selected.audioUrl ? (
              <NoteMusicPlayer
                noteId={selected.id}
                audioUrl={selected.audioUrl}
                audioTitle={selected.audioTitle}
                active
              />
            ) : selected.audioTitle ? (
              <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--z-muted)]">
                <MusicIcon size={12} />
                {selected.audioTitle}
              </p>
            ) : null}
            <button
              type="button"
              className="mt-5 w-full rounded-xl bg-[var(--z-surface-soft)] py-2.5 text-[13px] font-semibold"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
