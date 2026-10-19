"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  MusicSearchPicker,
  trackLabel,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";

const MAX = 60;

/** Bottom-sheet composer for a 24h note (replaces window.prompt). */
export function NoteComposer({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [text, setText] = useState("");
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [busy, setBusy] = useState(false);
  const value = text.trim();

  async function share(e: React.FormEvent) {
    e.preventDefault();
    if (!value || busy) return;
    setBusy(true);
    try {
      await api.createNote(value.slice(0, MAX), {
        audioTitle: musicTrack ? trackLabel(musicTrack) : undefined,
        audioUrl: musicTrack?.audioUrl ?? musicTrack?.previewUrl ?? undefined,
      });
      toast.success("Note shared");
      setText("");
      setMusicTrack(null);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't share note");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} label="New note">
      <form onSubmit={share} className="px-5 pb-5 pt-3">
        <p className="text-center text-sm font-semibold">New note</p>
        <p className="mt-1 text-center text-xs text-[var(--z-muted)]">
          Friends see it for 24 hours.
        </p>
        <div className="relative mx-auto mt-5 max-w-xs">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2}
            maxLength={MAX}
            placeholder="Share a thought…"
            aria-label="Note text"
            className="w-full resize-none rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-bg)] px-4 py-3 text-center text-[15px] outline-none focus:border-[var(--z-accent)] focus:ring-2 focus:ring-[var(--z-ring)]"
          />
          <span
            className={[
              "absolute bottom-2 right-3 text-[11px] tabular-nums",
              text.length >= MAX ? "text-[var(--z-danger)]" : "text-[var(--z-muted)]",
            ].join(" ")}
            aria-live="polite"
          >
            {text.length}/{MAX}
          </span>
        </div>
        <div className="mx-auto mt-3 max-w-xs">
          <MusicSearchPicker
            value={musicTrack}
            onChange={setMusicTrack}
            compact
          />
        </div>
        <Button type="submit" className="mt-4 w-full" disabled={!value || busy}>
          {busy ? "Sharing…" : "Share"}
        </Button>
      </form>
    </BottomSheet>
  );
}
