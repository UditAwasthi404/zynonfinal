"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Avatar } from "@/components/profile/avatar";

export function NotesTray() {
  const [notes, setNotes] = useState<
    Awaited<ReturnType<typeof api.notesTray>>
  >([]);
  const [text, setText] = useState("");

  useEffect(() => {
    void api.notesTray().then(setNotes).catch(() => undefined);
  }, []);

  if (!notes.length && !text) {
    return (
      <div className="mb-4 flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          placeholder="Share a note (friends only, 24h)"
          className="h-9 flex-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-xs"
        />
        <button
          type="button"
          className="text-xs font-semibold text-[var(--z-accent)]"
          onClick={() => {
            if (!text.trim()) return;
            void api
              .createNote(text.trim())
              .then(() => {
                setText("");
                return api.notesTray().then(setNotes);
              })
              .catch(() => undefined);
          }}
        >
          Post
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <div className="mb-2 flex gap-3 overflow-x-auto pb-1">
        <button
          type="button"
          className="flex w-14 shrink-0 flex-col items-center gap-1"
          onClick={() => {
            const t = window.prompt("Note (max 60 chars)");
            if (!t?.trim()) return;
            void api
              .createNote(t.trim())
              .then(() => api.notesTray().then(setNotes));
          }}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-[var(--z-border)] text-lg text-[var(--z-muted)]">
            +
          </span>
          <span className="text-[10px] text-[var(--z-muted)]">Note</span>
        </button>
        {notes.map((n) => (
          <div
            key={n.id}
            className="flex w-16 shrink-0 flex-col items-center gap-1"
            title={n.text}
          >
            <Avatar src={n.user.avatarUrl} name={n.user.username} size="md" />
            <span className="line-clamp-2 w-full text-center text-[10px] leading-tight">
              {n.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
