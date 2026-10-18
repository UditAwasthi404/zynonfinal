"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import {
  MusicSearchPicker,
  trackLabel,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { toast } from "@/components/ui/toaster";

type Note = Awaited<ReturnType<typeof api.notesTray>>[number];

export function HomeNotes({
  openSignal = 0,
}: {
  openSignal?: number;
}) {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Note | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [text, setText] = useState("");
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void api
      .notesTray()
      .then(setNotes)
      .catch(() => setNotes([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (openSignal > 0) openComposer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  function openComposer() {
    setText("");
    setMusicTrack(null);
    setError(null);
    setComposerOpen(true);
  }

  function submitNote() {
    const trimmed = text.trim();
    if (!trimmed) {
      setError("Write a short note (max 60 characters).");
      return;
    }
    setPending(true);
    setError(null);
    void api
      .createNote(trimmed.slice(0, 60), {
        audioTitle: musicTrack ? trackLabel(musicTrack) : undefined,
        audioUrl: musicTrack?.audioUrl ?? musicTrack?.previewUrl ?? undefined,
      })
      .then(() => {
        toast.success("Note live");
        setComposerOpen(false);
        load();
      })
      .catch(() => setError("Couldn't post note"))
      .finally(() => setPending(false));
  }

  if (!user) return null;
  if (loading && notes.length === 0) return null;

  return (
    <section
      className="mb-3 overflow-hidden border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)] z-enter"
      aria-label="Notes"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-[var(--z-border)] px-3 py-2.5">
        <div>
          <p className="z-glyph">Notes</p>
          <p className="text-[12px] text-[var(--z-muted)]">Burn in 24h</p>
        </div>
        <button
          type="button"
          onClick={openComposer}
          className="border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-accent)] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[var(--z-accent-ink)] shadow-[2px_2px_0_var(--z-text)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
        >
          New
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto px-3 py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={openComposer}
          className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 one-press"
          aria-label="Share your note"
        >
          <span className="relative flex h-[52px] w-[52px] items-center justify-center border-[1.5px] border-dashed border-[var(--z-border-strong)] bg-[var(--z-bg)]">
            <Avatar
              src={user.avatarUrl}
              name={user.username}
              size="sm"
              className="!h-10 !w-10 !rounded-[2px] opacity-80"
            />
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-accent)] text-[10px] font-bold text-[var(--z-accent-ink)]">
              +
            </span>
          </span>
          <span className="w-full truncate text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
            You
          </span>
        </button>

        {notes.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => setSelected(n)}
            className="flex w-[88px] shrink-0 flex-col items-center gap-1.5 one-press"
          >
            <span className="relative">
              <Avatar
                src={n.user.avatarUrl}
                name={n.user.username}
                size="md"
                className="!h-[52px] !w-[52px] !rounded-[2px] border-[1.5px] border-[var(--z-text)]"
              />
              <span className="absolute -bottom-1 left-1/2 max-w-[100px] -translate-x-1/2 border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-surface)] px-1.5 py-1 text-[10px] font-semibold leading-tight line-clamp-2 shadow-[2px_2px_0_var(--z-text)]">
                {n.text}
              </span>
            </span>
            <span className="mt-5 w-full truncate text-center text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
              {n.user.username === user.username ? "You" : n.user.username}
            </span>
          </button>
        ))}

        {notes.length === 0 ? (
          <p className="flex min-h-[64px] items-center text-[13px] text-[var(--z-muted)]">
            No notes — drop one.
          </p>
        ) : null}
      </div>

      {composerOpen ? (
        <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close"
            onClick={() => !pending && setComposerOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New note"
            className="relative z-10 w-full max-w-md border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)] sm:rounded-2xl"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--z-muted)]">
              New note
            </p>
            <h2
              className="mt-2 text-[1.5rem] font-bold tracking-[-0.03em]"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              Share something
            </h2>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 60))}
              maxLength={60}
              rows={3}
              placeholder="Up to 60 characters…"
              className="mt-4 w-full resize-none border-0 border-b border-[var(--z-text)] bg-transparent py-2 text-[15px] outline-none"
            />
            <p className="mt-1 text-right text-[11px] text-[var(--z-muted)]">
              {text.length}/60
            </p>
            <div className="mt-4">
              <MusicSearchPicker
                value={musicTrack}
                onChange={setMusicTrack}
                compact
              />
            </div>
            {error ? (
              <div className="mt-3">
                <InlineAlert
                  tone="error"
                  onDismiss={() => setError(null)}
                >
                  {error}
                </InlineAlert>
              </div>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => setComposerOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={pending}
                onClick={submitNote}
              >
                {pending ? "Posting…" : "Share note"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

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
            className="one-sheet relative z-10 w-full max-w-sm border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)] sm:rounded-[var(--z-radius)]"
          >
            <div className="one-sheet-handle sm:hidden" />
            <div className="flex items-center gap-3">
              <Avatar
                src={selected.user.avatarUrl}
                name={selected.user.username}
                size="md"
                className="!h-11 !w-11 !rounded-[3px] border-[1.5px] border-[var(--z-border-strong)]"
              />
              <div>
                <p className="font-extrabold uppercase tracking-[0.04em]">
                  @{selected.user.username}
                </p>
                <p className="z-glyph">Note</p>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-[18px] font-medium leading-snug">
              {selected.text}
            </p>
            {selected.user.id === user.id ? (
              <button
                type="button"
                className="mt-5 w-full border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-danger-soft)] py-3 text-[12px] font-extrabold uppercase tracking-[0.08em] text-[var(--z-danger)]"
                onClick={() => {
                  void api
                    .deleteNote(selected.id)
                    .then(() => {
                      setSelected(null);
                      toast.message("Note removed");
                      load();
                    })
                    .catch(() => toast.error("Couldn't delete note"));
                }}
              >
                Delete
              </button>
            ) : (
              <button
                type="button"
                className="mt-5 w-full border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-bg)] py-3 text-[12px] font-extrabold uppercase tracking-[0.08em]"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
