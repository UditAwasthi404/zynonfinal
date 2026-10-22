"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { NoteComposer } from "@/components/notes/note-composer";
import { NoteSheet } from "@/components/notes/note-sheet";
import { MusicIcon } from "@/components/ui/icons";
import { HeartIcon } from "@/components/feed/post-icons";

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
          className="text-[12px] font-semibold text-[var(--z-accent-text)]"
        >
          New
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 pt-9 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
              ) : n.likedByViewer ? (
                <span className="absolute -right-0.5 bottom-0 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--z-like)] text-white ring-2 ring-[var(--z-surface)]">
                  <HeartIcon filled size={8} />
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
        <NoteSheet
          note={selected}
          viewerId={user.id}
          onClose={() => setSelected(null)}
          onDeleted={load}
          onUpdated={(patch) => {
            setSelected((n) => (n ? { ...n, ...patch } : n));
            setNotes((list) =>
              list.map((n) =>
                n.id === selected.id ? { ...n, ...patch } : n,
              ),
            );
          }}
        />
      ) : null}
    </section>
  );
}
