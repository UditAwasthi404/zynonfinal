"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Avatar } from "@/components/profile/avatar";
import { NoteComposer } from "./note-composer";

export function NotesTray({ compact = false }: { compact?: boolean }) {
  const [notes, setNotes] = useState<
    Awaited<ReturnType<typeof api.notesTray>>
  >([]);

  useEffect(() => {
    void api.notesTray().then(setNotes).catch(() => undefined);
  }, []);

  const [composing, setComposing] = useState(false);
  const reload = () =>
    void api.notesTray().then(setNotes).catch(() => undefined);

  return (
    <div className={compact ? "mt-1" : "mb-4"}>
      <div className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          className="flex w-14 shrink-0 flex-col items-center gap-1"
          onClick={() => setComposing(true)}
          aria-label="Share your note"
        >
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-muted)]">
            <span className="text-sm font-semibold leading-none">Note</span>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--z-accent)] text-[10px] font-bold text-[var(--z-ink-fg)] ring-2 ring-[var(--z-bg)]">
              +
            </span>
          </span>
          <span className="w-full truncate text-center text-[12px] text-[var(--z-muted)]">
            Your note
          </span>
        </button>
        {notes.map((n) => (
          <div
            key={n.id}
            className="flex w-16 shrink-0 flex-col items-center gap-1"
            title={n.text}
          >
            <Avatar src={n.user.avatarUrl} name={n.user.username} size="md" />
            <span className="line-clamp-2 w-full text-center text-[12px] leading-tight text-[var(--z-muted)]">
              {n.text}
            </span>
          </div>
        ))}
      </div>
      <NoteComposer
        open={composing}
        onClose={() => setComposing(false)}
        onCreated={reload}
      />
    </div>
  );
}
