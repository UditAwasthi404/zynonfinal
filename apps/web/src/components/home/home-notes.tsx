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
import { MusicIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster";
import { useAutoMusic } from "@/hooks/use-auto-music";
import { setAutoMusicSound } from "@/lib/music-playback";

type Note = Awaited<ReturnType<typeof api.notesTray>>[number];

function NoteMusicPlayer({
  noteId,
  audioUrl,
  audioTitle,
  active,
}: {
  noteId: string;
  audioUrl: string;
  audioTitle?: string | null;
  active: boolean;
}) {
  const music = useAutoMusic(noteId, audioUrl, active);

  useEffect(() => {
    if (active && music.hasMusic) setAutoMusicSound(true);
  }, [active, music.hasMusic]);

  if (!music.hasMusic) return null;

  return (
    <button
      type="button"
      onClick={() => music.toggleSound()}
      className="mt-4 flex w-full items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-accent-soft)] px-3 py-2.5 text-left transition hover:bg-[var(--z-hover)]"
      aria-label={music.soundOn && music.playing ? "Mute note music" : "Play note music"}
    >
      <span
        className={[
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--z-accent-ink)]",
          music.playing ? "bg-[var(--z-accent)]" : "bg-[var(--z-secondary)]",
        ].join(" ")}
      >
        <MusicIcon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">
          {audioTitle || "Music"}
        </span>
        <span className="block text-[11px] text-[var(--z-muted)]">
          {music.blocked
            ? "Tap to play"
            : music.playing && music.soundOn
              ? "Playing · tap to mute"
              : "Tap to play"}
        </span>
      </span>
      <span
        className={[
          "h-2 w-2 shrink-0 rounded-full",
          music.playing && music.soundOn
            ? "bg-[var(--z-success)]"
            : "bg-[var(--z-muted)]",
        ].join(" ")}
        aria-hidden
      />
    </button>
  );
}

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
    <section className="relative z-20 -mx-1 z-enter" aria-label="Notes">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--z-muted)]">
          Notes
        </p>
        <button
          type="button"
          onClick={openComposer}
          className="text-[12px] font-semibold text-[var(--z-accent)] hover:opacity-80"
        >
          New
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto overflow-y-visible px-1 pb-1 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={openComposer}
          className="flex w-[72px] shrink-0 flex-col items-center gap-1.5 one-press"
          aria-label="Share your note"
        >
          <span className="relative flex h-[72px] w-[72px] items-end justify-center">
            <Avatar
              src={user.avatarUrl}
              name={user.username}
              size="md"
              className="!h-14 !w-14 !rounded-full opacity-90 ring-2 ring-[var(--z-border)]"
            />
            <span className="absolute left-1/2 top-0 z-10 flex w-[76px] -translate-x-1/2 items-center justify-center rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] px-2 py-1.5 text-center text-[11px] font-semibold leading-tight text-[var(--z-muted)] shadow-[var(--z-shadow-soft)]">
              Leave a note
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent)] text-[12px] font-bold text-[var(--z-accent-ink)] ring-2 ring-[var(--z-bg)]">
              +
            </span>
          </span>
          <span className="w-full truncate text-center text-[11px] text-[var(--z-muted)]">
            You
          </span>
        </button>

        {notes.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => setSelected(n)}
            className="flex w-[76px] shrink-0 flex-col items-center gap-1.5 one-press"
          >
            <span className="relative flex h-[72px] w-[72px] items-end justify-center">
              <Avatar
                src={n.user.avatarUrl}
                name={n.user.username}
                size="md"
                className="!h-14 !w-14 !rounded-full ring-2 ring-[var(--z-border)]"
              />
              <span className="absolute left-1/2 top-0 z-10 max-h-[44px] w-[84px] -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] px-2 py-1.5 text-center text-[11px] font-semibold leading-tight shadow-[var(--z-shadow-soft)] line-clamp-2">
                {n.text}
              </span>
              {n.audioUrl || n.audioTitle ? (
                <span className="absolute -right-0.5 bottom-0 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-accent-ink)] ring-2 ring-[var(--z-bg)]">
                  <MusicIcon size={10} />
                </span>
              ) : null}
            </span>
            <span className="w-full truncate text-center text-[11px] text-[var(--z-muted)]">
              {n.user.username === user.username ? "You" : n.user.username}
            </span>
          </button>
        ))}

        {notes.length === 0 ? (
          <p className="flex min-h-[72px] items-center text-[13px] text-[var(--z-muted)]">
            No notes yet — leave one.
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
            className="one-sheet relative z-10 w-full max-w-sm border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)] sm:rounded-[var(--z-radius)]"
          >
            <div className="one-sheet-handle sm:hidden" />
            <div className="flex items-center gap-3">
              <Avatar
                src={selected.user.avatarUrl}
                name={selected.user.username}
                size="md"
                className="!h-11 !w-11 !rounded-full ring-2 ring-[var(--z-accent)]/30"
              />
              <div>
                <p className="font-semibold tracking-tight">
                  @{selected.user.username}
                </p>
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--z-accent)]">
                  Note
                </p>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-[18px] font-medium leading-snug">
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
              <p className="mt-4 flex items-center gap-2 text-[13px] text-[var(--z-muted)]">
                <MusicIcon size={14} />
                {selected.audioTitle}
              </p>
            ) : null}
            {selected.user.id === user.id ? (
              <button
                type="button"
                className="mt-5 w-full rounded-xl bg-[var(--z-danger-soft)] py-3 text-[13px] font-semibold text-[var(--z-danger)]"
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
                className="mt-5 w-full rounded-xl bg-[var(--z-surface-soft)] py-3 text-[13px] font-semibold"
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
